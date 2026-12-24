import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { and, eq, isNull, or } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { album, photo, recipe, story } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { GUEST_COOKIE, guestCanSee } from "../albums/guests.ts";
import { photoUrlsFor } from "../albums/photo-url.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "../auth/sessions.ts";
import { openImage } from "./open-image.ts";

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
  const turned = (await openImage(upload, MAX_INPUT_PIXELS)).rotate().toColourspace("srgb");
  const size = (side: number, quality: number) =>
    turned
      .clone()
      .resize({ width: side, height: side, fit: "inside", withoutEnlargement: true })
      .webp({ quality, effort: 4 })
      .toBuffer({ resolveWithObject: true });
  const [full, small] = await Promise.all([size(FULL_SIDE, 84), size(SMALL_SIDE, 78)]);
  return { full: full.data, small: small.data, width: full.info.width, height: full.info.height };
}

/** Adds the routes that store and serve the photos of the albums, of the stories and of the recipes. */
export function registerAlbumMediaRoutes(app: FastifyInstance, services: Services) {
  const { db, config } = services;
  const mediaRoot = path.resolve(config.mediaDir);

  // A member gets each photo. A guest gets the photos of an album that the guest opened,
  // and never a photo of a story or of a recipe.
  app.get("/api/media/photo/:id/:size", async (request, reply) => {
    const { id, size } = request.params as { id: string; size: string };
    const sessionToken = request.cookies[SESSION_COOKIE];
    const member =
      sessionToken === undefined ? null : await findAccountBySessionToken(db, sessionToken);
    // An admin can see a removed photo, to decide if it comes back.
    const withRemoved =
      member?.role === "admin" && (request.query as { removed?: string }).removed === "1";
    const [row] =
      UUID.test(id) && (size === "small" || size === "full")
        ? withRemoved
          ? await db
              .select({ albumId: photo.albumId, path: photo.path, smallPath: photo.smallPath })
              .from(photo)
              .where(eq(photo.id, id))
          : await db
              .select({ albumId: photo.albumId, path: photo.path, smallPath: photo.smallPath })
              .from(photo)
              .leftJoin(album, and(eq(photo.albumId, album.id), isNull(album.removedAt)))
              .leftJoin(story, and(eq(photo.storyId, story.id), isNull(story.removedAt)))
              .leftJoin(recipe, and(eq(photo.recipeId, recipe.id), isNull(recipe.removedAt)))
              .where(
                and(
                  eq(photo.id, id),
                  isNull(photo.removedAt),
                  or(
                    eq(album.id, photo.albumId),
                    eq(story.id, photo.storyId),
                    eq(recipe.id, photo.recipeId),
                  ),
                ),
              )
        : [];
    const canSee =
      member !== null ||
      (row !== undefined &&
        row.albumId !== null &&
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
        // The browser does not keep a removed photo.
        .header(
          "cache-control",
          withRemoved ? "private, no-store" : "private, max-age=31536000, immutable",
        )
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
        "image/heic",
        "image/heif",
        "application/octet-stream",
      ],
      { parseAs: "buffer", bodyLimit: MAX_PHOTO_BYTES },
      (_request, body, done) => done(null, body),
    );

    /** Stores the photo of a request in the album, with the story or with the recipe of the address. */
    const addPhotoTo = (home: "album" | "story" | "recipe") =>
      async function addPhoto(request: FastifyRequest, reply: FastifyReply) {
        const sessionToken = request.cookies[SESSION_COOKIE];
        const member =
          sessionToken === undefined ? null : await findAccountBySessionToken(db, sessionToken);
        if (member === null) {
          return reply.code(401).send({ error: "Sign in first." });
        }
        const { id } = request.params as { id: string };
        const table = home === "album" ? album : home === "story" ? story : recipe;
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
        // The first bytes show the type of the file. Then the picture must also open.
        const prepared = Buffer.isBuffer(body) ? await preparePhoto(body).catch(() => null) : null;
        if (prepared === null) {
          return reply.code(415).send({ error: "The site cannot read this file as a photo." });
        }

        // The names come from the contents of the pictures, never from the browser.
        const hash = createHash("sha256").update(prepared.full).digest("hex");
        const folder = `${home}/${owner.id}`;
        await mkdir(path.join(mediaRoot, folder), { recursive: true });
        await Promise.all([
          writeFile(path.join(mediaRoot, `${folder}/${hash}.webp`), prepared.full),
          writeFile(path.join(mediaRoot, `${folder}/${hash}-small.webp`), prepared.small),
        ]);
        const [created] = await db
          .insert(photo)
          .values({
            ...(home === "album"
              ? { albumId: owner.id }
              : home === "story"
                ? { storyId: owner.id }
                : { recipeId: owner.id }),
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
      };

    scope.post("/api/media/album/:id/photos", addPhotoTo("album"));
    scope.post("/api/media/story/:id/photos", addPhotoTo("story"));
    scope.post("/api/media/recipe/:id/photos", addPhotoTo("recipe"));
  });
}
