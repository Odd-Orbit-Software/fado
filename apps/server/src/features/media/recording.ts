import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { mkdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNull, or } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { recipe, recording, story } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "../auth/sessions.ts";
import { detectAudioType } from "./audio-type.ts";
import { recordingUrlFor } from "./recording-url.ts";

/** A recording of 30 MB is about 30 minutes of speech from a phone. */
export const MAX_RECORDING_BYTES = 30 * 1024 * 1024;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cleanName(typed: unknown) {
  const name = typeof typed === "string" ? typed : "";
  const clean = Array.from(name, (letter) => {
    const code = letter.charCodeAt(0);
    return code < 32 || code === 127 ? " " : letter;
  }).join("");
  return clean.replace(/\s+/g, " ").trim().slice(0, 120);
}

/**
 * The part of a file that a browser asks for with a `Range` header.
 * A browser needs this to play a sound file from a later point. Null for no part or a wrong part.
 */
export function rangeOf(header: string | undefined, size: number) {
  const found = /^bytes=(\d*)-(\d*)$/.exec(header ?? "");
  if (found === null || (found[1] === "" && found[2] === "")) {
    return null;
  }
  // "-500" is the last 500 bytes.
  const start = found[1] === "" ? Math.max(0, size - Number(found[2])) : Number(found[1]);
  const end = found[1] === "" || found[2] === "" ? size - 1 : Math.min(Number(found[2]), size - 1);
  return start > end || start >= size ? null : { start, end };
}

export function registerRecordingRoutes(app: FastifyInstance, services: Services) {
  const { db, config } = services;
  const mediaRoot = path.resolve(config.mediaDir);
  const memberOf = (token: string | undefined) =>
    token === undefined ? null : findAccountBySessionToken(db, token);

  // Only a member gets a recording.
  app.get("/api/media/recording/:id", async (request, reply) => {
    if ((await memberOf(request.cookies[SESSION_COOKIE])) === null) {
      return reply.code(401).send({ error: "Sign in first." });
    }
    const { id } = request.params as { id: string };
    const [row] = UUID.test(id)
      ? await db
          .select({ path: recording.path, mime: recording.mime })
          .from(recording)
          .leftJoin(story, and(eq(recording.storyId, story.id), isNull(story.removedAt)))
          .leftJoin(recipe, and(eq(recording.recipeId, recipe.id), isNull(recipe.removedAt)))
          .where(
            and(
              eq(recording.id, id),
              isNull(recording.removedAt),
              // The story or the recipe of the recording must be on the site.
              or(eq(story.id, recording.storyId), eq(recipe.id, recording.recipeId)),
            ),
          )
      : [];
    const file = row === undefined ? null : path.join(mediaRoot, row.path);
    const size =
      file === null
        ? null
        : await stat(file).then(
            (facts) => facts.size,
            () => null,
          );
    if (row === undefined || file === null || size === null) {
      return reply.code(404).send({ error: "This recording does not exist." });
    }
    reply
      .header("content-type", row.mime)
      .header("x-content-type-options", "nosniff")
      .header("accept-ranges", "bytes")
      .header("cache-control", "private, max-age=31536000, immutable");
    const wanted = request.headers.range;
    const part = rangeOf(wanted, size);
    if (wanted !== undefined && part === null) {
      return reply.code(416).header("content-range", `bytes */${size}`).send();
    }
    if (part === null) {
      return reply.header("content-length", size).send(createReadStream(file));
    }
    return reply
      .code(206)
      .header("content-range", `bytes ${part.start}-${part.end}/${size}`)
      .header("content-length", part.end - part.start + 1)
      .send(createReadStream(file, part));
  });

  // The body of the request is one sound file and nothing else.
  app.register(async (scope) => {
    scope.addContentTypeParser(
      [
        "audio/webm",
        "audio/ogg",
        "audio/mp4",
        "audio/mpeg",
        "audio/wav",
        "audio/aac",
        "audio/x-m4a",
        "application/octet-stream",
      ],
      { parseAs: "buffer", bodyLimit: MAX_RECORDING_BYTES },
      (_request, body, done) => done(null, body),
    );

    /** Stores the recording of a request with the story or with the recipe of the address. */
    const addRecordingTo = (home: "story" | "recipe") =>
      async function addRecording(request: FastifyRequest, reply: FastifyReply) {
        const member = await memberOf(request.cookies[SESSION_COOKIE]);
        if (member === null) {
          return reply.code(401).send({ error: "Sign in first." });
        }
        const { id } = request.params as { id: string };
        const table = home === "story" ? story : recipe;
        const [owner] = UUID.test(id)
          ? await db
              .select({ id: table.id })
              .from(table)
              .where(and(eq(table.id, id), isNull(table.removedAt)))
          : [];
        if (owner === undefined) {
          return reply.code(404).send({ error: `This ${home} does not exist.` });
        }
        const body = request.body;
        // The first bytes show the type of the file.
        const type = Buffer.isBuffer(body) ? detectAudioType(body) : null;
        if (!Buffer.isBuffer(body) || type === null) {
          return reply.code(415).send({ error: "The site cannot read this file as a recording." });
        }
        const name = cleanName((request.query as { name?: unknown }).name);
        if (name === "") {
          return reply.code(400).send({ error: "Say what the recording is." });
        }
        // The name of the file comes from its contents, never from the browser.
        const hash = createHash("sha256").update(body).digest("hex");
        const folder = `${home}/${owner.id}`;
        const file = `${folder}/${hash}.${type.extension}`;
        await mkdir(path.join(mediaRoot, folder), { recursive: true });
        await writeFile(path.join(mediaRoot, file), body);
        const [created] = await db
          .insert(recording)
          .values({
            ...(home === "story" ? { storyId: owner.id } : { recipeId: owner.id }),
            name,
            path: file,
            mime: type.mime,
            size: body.length,
            addedBy: member.id,
          })
          .returning({ id: recording.id });
        if (created === undefined) {
          return reply.code(500).send({ error: "The site could not save the recording." });
        }
        return { id: created.id, url: recordingUrlFor(created.id) };
      };

    scope.post("/api/media/story/:id/recordings", addRecordingTo("story"));
    scope.post("/api/media/recipe/:id/recordings", addRecordingTo("recipe"));
  });
}
