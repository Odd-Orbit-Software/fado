import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { family } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "../auth/sessions.ts";
import { CREST_URL, crestUrlFor } from "./crest-url.ts";
import { detectImageType } from "./image-type.ts";
import { prepareCrest } from "./prepare-crest.ts";

const MAX_CREST_BYTES = 5 * 1024 * 1024;
const CREST_FOLDER = "crest";

/** Adds the routes that store and serve the family crest. */
export function registerCrestRoutes(app: FastifyInstance, services: Services) {
  const { db, config } = services;
  const mediaRoot = path.resolve(config.mediaDir);

  // Each visitor can get the crest, because the login page shows it.
  app.get(CREST_URL, async (_request, reply) => {
    const [row] = await db.select({ crestPath: family.crestPath }).from(family).limit(1);
    const crestPath = row?.crestPath ?? null;
    if (crestPath === null) {
      return reply.code(404).send({ error: "This family has no crest." });
    }
    const bytes = await readFile(path.join(mediaRoot, crestPath)).catch(() => null);
    const type = bytes === null ? null : detectImageType(bytes);
    if (bytes === null || type === null) {
      return reply.code(404).send({ error: "This family has no crest." });
    }
    return (
      reply
        .header("content-type", type.mime)
        .header("x-content-type-options", "nosniff")
        // The address changes with the crest, so a browser can keep its copy.
        .header("cache-control", "public, max-age=31536000, immutable")
        .send(bytes)
    );
  });

  // The body of the request is the image file and nothing else.
  app.register(async (scope) => {
    scope.addContentTypeParser(
      ["image/png", "image/jpeg", "image/webp", "application/octet-stream"],
      { parseAs: "buffer", bodyLimit: MAX_CREST_BYTES },
      (_request, body, done) => done(null, body),
    );

    scope.put(CREST_URL, async (request, reply) => {
      const token = request.cookies[SESSION_COOKIE];
      const member = token === undefined ? null : await findAccountBySessionToken(db, token);
      if (member === null) {
        return reply.code(401).send({ error: "Sign in first." });
      }
      if (member.role !== "admin") {
        return reply.code(403).send({ error: "Only an admin can change the crest." });
      }
      const body = request.body;
      // The first bytes show the type of the file. Then the picture must also open.
      const crest =
        Buffer.isBuffer(body) && detectImageType(body) !== null
          ? await prepareCrest(body).catch(() => null)
          : null;
      if (crest === null) {
        return reply.code(415).send({ error: "The crest must be a PNG, JPEG or WebP image." });
      }
      const [current] = await db.select().from(family).limit(1);
      if (current === undefined) {
        return reply.code(409).send({ error: "Set up the site first." });
      }

      // The name comes from the contents of the file, never from the browser.
      const hash = createHash("sha256").update(crest).digest("hex");
      const crestPath = `${CREST_FOLDER}/${hash}.webp`;
      await mkdir(path.join(mediaRoot, CREST_FOLDER), { recursive: true });
      await writeFile(path.join(mediaRoot, crestPath), crest);
      await db.update(family).set({ crestPath });
      if (current.crestPath !== null && current.crestPath !== crestPath) {
        await rm(path.join(mediaRoot, current.crestPath), { force: true });
      }
      return { crestUrl: crestUrlFor(crestPath) };
    });
  });
}
