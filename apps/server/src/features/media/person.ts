import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { displayName } from "@app/shared";
import { eq } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { person, personFile } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "../auth/sessions.ts";
import { record, startAction } from "../tree/changes.ts";
import { detectFileType } from "./image-type.ts";
import { openImage } from "./open-image.ts";
import { fileUrlFor, pictureUrlFor } from "./person-url.ts";

export const MAX_PICTURE_BYTES = 12 * 1024 * 1024;
export const MAX_FILE_BYTES = 25 * 1024 * 1024;
/** The longest side of a stored picture of a person, in pixels. */
const MAX_SIDE = 1400;
const MAX_INPUT_PIXELS = 60_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Makes an uploaded photo into the picture that the site stores: not larger than necessary,
 * turned the correct way up, and with no facts from the camera, such as the place of the photo.
 * A GIF that moves gives its first picture.
 */
export const preparePicture = async (upload: Buffer) =>
  (await openImage(upload, MAX_INPUT_PIXELS))
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .toColourspace("srgb")
    .webp({ quality: 84, effort: 4 })
    .toBuffer();

/** The name of a file for the member: no control characters, and not too long. */
function cleanName(typed: unknown) {
  const name = typeof typed === "string" ? typed : "";
  const clean = Array.from(name, (letter) => {
    const code = letter.charCodeAt(0);
    return code < 32 || code === 127 ? " " : letter;
  }).join("");
  return clean.replace(/\s+/g, " ").trim().slice(0, 120);
}

/**
 * Adds the routes for the picture and the files of a person.
 * Only a member gets them, because the tree is private.
 */
export function registerPersonMediaRoutes(app: FastifyInstance, services: Services) {
  const { db, config } = services;
  const mediaRoot = path.resolve(config.mediaDir);

  async function memberOf(request: FastifyRequest, reply: FastifyReply) {
    const token = request.cookies[SESSION_COOKIE];
    const member = token === undefined ? null : await findAccountBySessionToken(db, token);
    if (member === null) {
      await reply.code(401).send({ error: "Sign in first." });
    }
    return member;
  }

  /** Finds the person of the request. A locked person is only for an admin to change. */
  async function personToChange(
    request: FastifyRequest,
    reply: FastifyReply,
    member: { role: string },
  ) {
    const { id } = request.params as { id: string };
    const [row] = UUID.test(id) ? await db.select().from(person).where(eq(person.id, id)) : [];
    if (row === undefined) {
      await reply.code(404).send({ error: "This person is not on the tree." });
      return null;
    }
    if (row.lockedAt !== null && member.role !== "admin") {
      await reply.code(403).send({
        error: `An admin locked ${displayName(row)}. Ask an admin to make this change.`,
      });
      return null;
    }
    return row;
  }

  /** Writes bytes below the folder of the person. The name comes from the contents, never from the browser. */
  async function store(personId: string, bytes: Buffer, extension: string) {
    const hash = createHash("sha256").update(bytes).digest("hex");
    const filePath = `person/${personId}/${hash}.${extension}`;
    await mkdir(path.join(mediaRoot, "person", personId), { recursive: true });
    await writeFile(path.join(mediaRoot, filePath), bytes);
    return filePath;
  }

  app.get("/api/media/person/:id/picture", async (request, reply) => {
    if ((await memberOf(request, reply)) === null) {
      return reply;
    }
    const { id } = request.params as { id: string };
    const [row] = UUID.test(id)
      ? await db.select({ photoPath: person.photoPath }).from(person).where(eq(person.id, id))
      : [];
    const photoPath = row?.photoPath ?? null;
    const bytes =
      photoPath === null ? null : await readFile(path.join(mediaRoot, photoPath)).catch(() => null);
    if (bytes === null) {
      return reply.code(404).send({ error: "This person has no picture." });
    }
    return (
      reply
        .header("content-type", "image/webp")
        .header("x-content-type-options", "nosniff")
        // The address changes with the picture. Only the browser of the member keeps a copy.
        .header("cache-control", "private, max-age=31536000, immutable")
        .send(bytes)
    );
  });

  app.get("/api/media/file/:id", async (request, reply) => {
    if ((await memberOf(request, reply)) === null) {
      return reply;
    }
    const { id } = request.params as { id: string };
    const [row] = UUID.test(id)
      ? await db.select().from(personFile).where(eq(personFile.id, id))
      : [];
    const bytes =
      row === undefined ? null : await readFile(path.join(mediaRoot, row.path)).catch(() => null);
    if (row === undefined || bytes === null) {
      return reply.code(404).send({ error: "This file does not exist." });
    }
    const extension = row.path.slice(row.path.lastIndexOf(".") + 1);
    return reply
      .header("content-type", row.mime)
      .header("x-content-type-options", "nosniff")
      .header(
        "content-disposition",
        // A browser cannot show a TIFF picture, so the member gets it as a download.
        `${row.mime === "image/tiff" ? "attachment" : "inline"}; filename*=UTF-8''${encodeURIComponent(`${row.name}.${extension}`)}`,
      )
      .header("cache-control", "private, max-age=3600")
      .send(bytes);
  });

  // The body of each of these requests is the file and nothing else.
  app.register(async (scope) => {
    scope.addContentTypeParser(
      [
        "image/png",
        "image/jpeg",
        "image/webp",
        "image/gif",
        "image/tiff",
        "image/avif",
        "image/heic",
        "image/heif",
        "application/pdf",
        "application/octet-stream",
      ],
      { parseAs: "buffer", bodyLimit: MAX_FILE_BYTES },
      (_request, body, done) => done(null, body),
    );

    scope.put(
      "/api/media/person/:id/picture",
      { bodyLimit: MAX_PICTURE_BYTES },
      async (request, reply) => {
        const member = await memberOf(request, reply);
        const before = member === null ? null : await personToChange(request, reply, member);
        if (member === null || before === null) {
          return reply;
        }
        const body = request.body;
        // The first bytes show the type of the file. Then the picture must also open.
        const picture = Buffer.isBuffer(body) ? await preparePicture(body).catch(() => null) : null;
        if (picture === null) {
          return reply.code(415).send({ error: "The picture must be an image file." });
        }
        const photoPath = await store(before.id, picture, "webp");
        await db.transaction(async (tx) => {
          const action = startAction(
            tx,
            member.id,
            `changed the picture of ${displayName(before)}`,
          );
          const [after] = await tx
            .update(person)
            .set({ photoPath, updatedAt: new Date() })
            .where(eq(person.id, before.id))
            .returning();
          await record(action, "person", before, after ?? null);
        });
        // An older picture stays in the folder, so an undo can show it again.
        return { pictureUrl: pictureUrlFor(before.id, photoPath) };
      },
    );

    scope.post("/api/media/person/:id/files", async (request, reply) => {
      const member = await memberOf(request, reply);
      const owner = member === null ? null : await personToChange(request, reply, member);
      if (member === null || owner === null) {
        return reply;
      }
      let body = request.body;
      let type = Buffer.isBuffer(body) ? detectFileType(body) : null;
      // A browser cannot show a HEIC picture, so the site keeps it as a JPEG picture.
      if (Buffer.isBuffer(body) && type?.extension === "heic") {
        body = await openImage(body, MAX_INPUT_PIXELS)
          .then((image) => image.jpeg({ quality: 90 }).toBuffer())
          .catch(() => null);
        type = body === null ? null : { extension: "jpg", mime: "image/jpeg" };
      }
      if (!Buffer.isBuffer(body) || type === null) {
        return reply.code(415).send({ error: "The file must be a PDF document or a picture." });
      }
      const name = cleanName((request.query as { name?: unknown }).name);
      if (name === "") {
        return reply.code(400).send({ error: "Give the file a name." });
      }
      const filePath = await store(owner.id, body, type.extension);
      const created = await db.transaction(async (tx) => {
        const action = startAction(tx, member.id, `added a file to ${displayName(owner)}`);
        const [row] = await tx
          .insert(personFile)
          .values({
            personId: owner.id,
            name,
            mime: type.mime,
            size: body.length,
            path: filePath,
            addedBy: member.id,
          })
          .returning();
        await record(action, "personFile", null, row ?? null);
        return row;
      });
      if (created === undefined) {
        return reply.code(500).send({ error: "The site could not save the file." });
      }
      return { id: created.id, url: fileUrlFor(created.id) };
    });
  });
}
