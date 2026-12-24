import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";
import { album, photo } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { GUEST_COOKIE, guestCanSee } from "../albums/guests.ts";
import { photoUrlsFor } from "../albums/photo-url.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "../auth/sessions.ts";
import { detectFileType } from "./image-type.ts";

export const MAX_PHOTO_BYTES = 30 * 1024 * 1024;
/** The longest side of the large picture and of the small picture, in pixels. */
const FULL_SIDE = 2400;
const SMALL_SIDE = 640;
const MAX_INPUT_PIXELS = 80_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Makes the two pictures that the site stores for a photo. Each is a new WebP file, turned
 * the correct way up, with no facts from the camera, such as the place of the photo.
 */
export async function preparePhoto(upload: Buffer) {
  const turned = sharp(upload, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .toColourspace("srgb");
  const size = (side: number, quality: number) =>
    turned
      .clone()
      .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });
  const [full, small] = await Promise.all([size(FULL_SIDE, 84), size(SMALL_SIDE, 78)]);
  return { full: full.data, small: small.data, width: full.info.width, height: full.info.height };
}

/** Adds the routes that store and serve the photos of the albums. */
export function registerAlbumMediaRoutes(app: FastifyInstance, services: Services) {
  const { db, config } = services;
  const mediaRoot = path.resolve(config.mediaDir);

  // A member gets each photo. A guest gets the photos of an album that the guest opened.
  app.get("/api/media/photo/:id/:size", async (request, reply) => {
    const { id, size } = request.params as { id: string; size: string };
    const [row] =
      UUID.test(id) && (size === "small" || size === "full")
        ? await db
            .select({ albumId: photo.albumId, path: photo.path, smallPath: photo.smallPath })
            .from(photo)
            .innerJoin(album, eq(photo.albumId, album.id))
            .where(and(eq(photo.id, id), isNull(photo.removedAt), isNull(album.removedAt)))
        : [];
    const sessionToken = request.cookies[SESSION_COOKIE];
    const member =
      sessionToken === undefined ? null : await findAccountBySessionToken(db, sessionToken);
    const canSee =
      member !== null ||
      (row !== undefined &&
        (await guestCanSee(db, request.cookies[GUEST_COOKIE] ?? null, row.albumId)));
    if (!canSee) {
      return reply.code(401).send({ error: "Sign in first." });
    }
    const bytes =
      row === undefined
        ? null
        : await readFile(path.join(mediaRoot, size === "small" ? row.smallPath : row.path)).catch(
            () => null,
          );
    if (bytes === null) {
      return reply.code(404).send({ error: "This photo does not exist." });
    }
    return (
      reply
        .header("content-type", "image/webp")
        .header("x-content-type-options", "nosniff")
        // The picture of a photo never changes. Only the browser of the person keeps a copy.
        .header("cache-control", "private, max-age=31536000, immutable")
        .send(bytes)
    );
  });

  // The body of the request is one photo and nothing else.
  app.register(async (scope) => {
    scope.addContentTypeParser(
      [
        "image/png",
        "image/jpeg",
        "image/webp",
        "image/gif",
        "image/tiff",
        "image/avif",
        "application/octet-stream",
      ],
      { parseAs: "buffer", bodyLimit: MAX_PHOTO_BYTES },
      (_request, body, done) => done(null, body),
    );

    scope.post("/api/media/album/:id/photos", async (request, reply) => {
      const sessionToken = request.cookies[SESSION_COOKIE];
      const member =
        sessionToken === undefined ? null : await findAccountBySessionToken(db, sessionToken);
      if (member === null) {
        return reply.code(401).send({ error: "Sign in first." });
      }
      const { id } = request.params as { id: string };
      const [owner] = UUID.test(id)
        ? await db
            .select({ id: album.id })
            .from(album)
            .where(and(eq(album.id, id), isNull(album.removedAt)))
        : [];
      if (owner === undefined) {
        return reply.code(404).send({ error: "This album does not exist." });
      }
      const body = request.body;
      // The first bytes show the type of the file. Then the picture must also open.
      const type = Buffer.isBuffer(body) ? detectFileType(body) : null;
      const prepared =
        Buffer.isBuffer(body) && type !== null && type.extension !== "pdf"
          ? await preparePhoto(body).catch(() => null)
          : null;
      if (prepared === null) {
        return reply.code(415).send({ error: "The site cannot read this file as a photo." });
      }

      // The names come from the contents of the pictures, never from the browser.
      const hash = createHash("sha256").update(prepared.full).digest("hex");
      const folder = `album/${owner.id}`;
      await mkdir(path.join(mediaRoot, folder), { recursive: true });
      await Promise.all([
        writeFile(path.join(mediaRoot, `${folder}/${hash}.webp`), prepared.full),
        writeFile(path.join(mediaRoot, `${folder}/${hash}-small.webp`), prepared.small),
      ]);
      const [created] = await db
        .insert(photo)
        .values({
          albumId: owner.id,
          path: `${folder}/${hash}.webp`,
          smallPath: `${folder}/${hash}-small.webp`,
          width: prepared.width,
          height: prepared.height,
          addedBy: member.id,
        })
        .returning({ id: photo.id });
      if (created === undefined) {
        return reply.code(500).send({ error: "The site could not save the photo." });
      }
      return { id: created.id, ...photoUrlsFor(created.id) };
    });
  });
}
