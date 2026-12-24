import { randomBytes } from "node:crypto";
import { partialDateSchema } from "@app/shared";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../../db/client.ts";
import { account, album, family, photo, photoPerson, recipe, story } from "../../db/schema.ts";
import { newSharePassword, normalizeSharePassword } from "../../security/share-password.ts";
import { secretsMatch } from "../../security/tokens.ts";
import { memberProcedure, publicProcedure, router } from "../../trpc/trpc.ts";
import { closeForGuests, guestCanSee, openForGuest } from "./guests.ts";
import { photoUrlsFor } from "./photo-url.ts";

const idInput = z.object({ id: z.uuid() });
const nameSchema = z.string().trim().min(1, "Give the album a name.").max(120);
const albumFields = z.object({ name: nameSchema, date: partialDateSchema.nullable() });
const captionSchema = z
  .string()
  .trim()
  .max(500)
  .transform((text) => (text === "" ? null : text));

type Reader = Pick<Database, "select">;

const NO_ALBUM = new TRPCError({ code: "NOT_FOUND", message: "This album does not exist." });
const NO_PHOTO = new TRPCError({ code: "NOT_FOUND", message: "This photo does not exist." });

async function getAlbum(db: Reader, id: string) {
  const [row] = await db
    .select()
    .from(album)
    .where(and(eq(album.id, id), isNull(album.removedAt)));
  if (row === undefined) {
    throw NO_ALBUM;
  }
  return row;
}

/** The address of the page of a photo, which is in an album, with a story or with a recipe. */
export const photoPageOf = (one: {
  id: string;
  albumId: string | null;
  storyId: string | null;
  recipeId: string | null;
}) =>
  one.albumId !== null
    ? `/photos/${one.albumId}/photo/${one.id}`
    : one.storyId !== null
      ? `/stories/${one.storyId}/photo/${one.id}`
      : `/recipes/${one.recipeId}/photo/${one.id}`;

/** The photos of an album, of a story or of a recipe that a member did not remove, in their order. */
export async function photosOf(
  db: Reader,
  home: { albumId: string } | { storyId: string } | { recipeId: string },
) {
  const rows = await db
    .select({
      id: photo.id,
      width: photo.width,
      height: photo.height,
      caption: photo.caption,
      createdAt: photo.createdAt,
      addedByName: account.name,
    })
    .from(photo)
    .leftJoin(account, eq(photo.addedBy, account.id))
    .where(
      and(
        "albumId" in home
          ? eq(photo.albumId, home.albumId)
          : "storyId" in home
            ? eq(photo.storyId, home.storyId)
            : eq(photo.recipeId, home.recipeId),
        isNull(photo.removedAt),
      ),
    )
    .orderBy(asc(photo.seq));
  const people = await peopleOf(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => ({
    ...row,
    ...photoUrlsFor(row.id),
    /** The ids of the people of the tree who are in the photo. */
    people: people.get(row.id) ?? [],
  }));
}

/** The people in each of the photos, in the order in which members added them. */
async function peopleOf(db: Reader, photoIds: string[]) {
  const rows =
    photoIds.length === 0
      ? []
      : await db
          .select({ photoId: photoPerson.photoId, personId: photoPerson.personId })
          .from(photoPerson)
          .where(inArray(photoPerson.photoId, photoIds))
          .orderBy(asc(photoPerson.createdAt));
  const byPhoto = new Map<string, string[]>();
  for (const row of rows) {
    byPhoto.set(row.photoId, [...(byPhoto.get(row.photoId) ?? []), row.personId]);
  }
  return byPhoto;
}

const shareLink = (publicUrl: string, token: string) => `${publicUrl}/shared/${token}`;

export const albumRouter = router({
  /** Each album with its first photos, the album with the newest photo first. */
  list: memberProcedure.query(async ({ ctx }) => {
    const albums = await ctx.db
      .select({
        id: album.id,
        name: album.name,
        date: album.date,
        coverPhotoId: album.coverPhotoId,
        shareToken: album.shareToken,
        createdAt: album.createdAt,
        createdByName: account.name,
      })
      .from(album)
      .leftJoin(account, eq(album.createdBy, account.id))
      .where(isNull(album.removedAt));
    const photos = await ctx.db
      .select({
        id: photo.id,
        albumId: photo.albumId,
        width: photo.width,
        height: photo.height,
        caption: photo.caption,
        createdAt: photo.createdAt,
      })
      .from(photo)
      .where(and(isNull(photo.removedAt), isNotNull(photo.albumId)))
      .orderBy(asc(photo.seq));
    const byAlbum = Map.groupBy(photos, (row) => row.albumId);

    return albums
      .map(({ coverPhotoId, shareToken, ...rest }) => {
        const mine = byAlbum.get(rest.id) ?? [];
        const cover = mine.find((row) => row.id === coverPhotoId);
        const first = cover === undefined ? mine : [cover, ...mine.filter((row) => row !== cover)];
        const newestAt = new Date(
          Math.max(rest.createdAt.getTime(), ...mine.map((row) => row.createdAt.getTime())),
        );
        return {
          ...rest,
          isShared: shareToken !== null,
          photoCount: mine.length,
          newestAt,
          /** The cover and the two photos after it. */
          photos: first.slice(0, 3).map((row) => ({
            id: row.id,
            width: row.width,
            height: row.height,
            caption: row.caption,
            ...photoUrlsFor(row.id),
          })),
        };
      })
      .sort((a, b) => b.newestAt.getTime() - a.newestAt.getTime());
  }),

  /** One album with all its photos. */
  get: memberProcedure.input(idInput).query(async ({ ctx, input }) => {
    const row = await getAlbum(ctx.db, input.id);
    const [creator] =
      row.createdBy === null
        ? []
        : await ctx.db
            .select({ name: account.name })
            .from(account)
            .where(eq(account.id, row.createdBy));
    return {
      id: row.id,
      name: row.name,
      date: row.date,
      coverPhotoId: row.coverPhotoId,
      createdByName: creator?.name ?? null,
      /** The link and the password for guests. Null when the album is not shared. */
      share:
        row.shareToken === null || row.sharePassword === null
          ? null
          : { link: shareLink(ctx.config.publicUrl, row.shareToken), password: row.sharePassword },
      photos: await photosOf(ctx.db, { albumId: row.id }),
    };
  }),

  create: memberProcedure.input(albumFields).mutation(async ({ ctx, input }) => {
    const [created] = await ctx.db
      .insert(album)
      .values({ ...input, createdBy: ctx.account.id })
      .returning({ id: album.id });
    if (created === undefined) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    }
    return created;
  }),

  update: memberProcedure
    .input(idInput.extend(albumFields.shape))
    .mutation(async ({ ctx, input }) => {
      await getAlbum(ctx.db, input.id);
      await ctx.db
        .update(album)
        .set({ name: input.name, date: input.date, updatedAt: new Date() })
        .where(eq(album.id, input.id));
      return { done: true };
    }),

  /** Removes an album. The album and its photos stay in the database, so `restore` can put it back. */
  remove: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await getAlbum(ctx.db, input.id);
    await ctx.db.transaction(async (tx) => {
      await tx.update(album).set({ removedAt: new Date() }).where(eq(album.id, input.id));
      await closeForGuests(tx, input.id);
    });
    return { done: true };
  }),

  restore: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const restored = await ctx.db
      .update(album)
      .set({ removedAt: null })
      .where(and(eq(album.id, input.id), isNotNull(album.removedAt)))
      .returning({ id: album.id });
    if (restored.length === 0) {
      throw NO_ALBUM;
    }
    return { done: true };
  }),

  /** Chooses the photo that shows the album in a list. */
  setCover: memberProcedure
    .input(idInput.extend({ photoId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await getAlbum(ctx.db, input.id);
      const [row] = await ctx.db
        .select({ id: photo.id })
        .from(photo)
        .where(
          and(eq(photo.id, input.photoId), eq(photo.albumId, input.id), isNull(photo.removedAt)),
        );
      if (row === undefined) {
        throw NO_PHOTO;
      }
      await ctx.db.update(album).set({ coverPhotoId: input.photoId }).where(eq(album.id, input.id));
      return { done: true };
    }),

  setCaption: memberProcedure
    .input(z.object({ photoId: z.uuid(), caption: captionSchema }))
    .mutation(async ({ ctx, input }) => {
      const updated = await ctx.db
        .update(photo)
        .set({ caption: input.caption })
        .where(and(eq(photo.id, input.photoId), isNull(photo.removedAt)))
        .returning({ id: photo.id });
      if (updated.length === 0) {
        throw NO_PHOTO;
      }
      return { done: true };
    }),

  /**
   * Says which people of the tree are in a photo. The list replaces the list that the photo had.
   * The server does not make sure that each id is a person: a page shows only people of the tree.
   */
  setPhotoPeople: memberProcedure
    .input(z.object({ photoId: z.uuid(), people: z.array(z.uuid()).max(60) }))
    .mutation(async ({ ctx, input }) => {
      const [row] = await ctx.db
        .select({ id: photo.id })
        .from(photo)
        .where(and(eq(photo.id, input.photoId), isNull(photo.removedAt)));
      if (row === undefined) {
        throw NO_PHOTO;
      }
      const people = [...new Set(input.people)];
      await ctx.db.transaction(async (tx) => {
        const before = await tx
          .select({ personId: photoPerson.personId })
          .from(photoPerson)
          .where(eq(photoPerson.photoId, input.photoId));
        const had = new Set(before.map((one) => one.personId));
        const gone = [...had].filter((id) => !people.includes(id));
        if (gone.length > 0) {
          await tx
            .delete(photoPerson)
            .where(
              and(eq(photoPerson.photoId, input.photoId), inArray(photoPerson.personId, gone)),
            );
        }
        // Each new person gets a later time, so the order of the list stays.
        const start = Date.now();
        const added = people.filter((id) => !had.has(id));
        if (added.length > 0) {
          await tx.insert(photoPerson).values(
            added.map((personId, index) => ({
              photoId: input.photoId,
              personId,
              addedBy: ctx.account.id,
              createdAt: new Date(start + index),
            })),
          );
        }
      });
      return { done: true };
    }),

  /**
   * The photos that a person is in, the newest first. Each photo says where it is:
   * in an album, with a story or with a recipe.
   */
  ofPerson: memberProcedure
    .input(z.object({ personId: z.uuid() }))
    .query(async ({ ctx, input }) => {
      const rows = await ctx.db
        .select({
          id: photo.id,
          width: photo.width,
          height: photo.height,
          caption: photo.caption,
          albumId: album.id,
          albumName: album.name,
          storyId: story.id,
          storyTitle: story.title,
          recipeId: recipe.id,
          recipeTitle: recipe.title,
        })
        .from(photoPerson)
        .innerJoin(photo, eq(photoPerson.photoId, photo.id))
        .leftJoin(album, and(eq(photo.albumId, album.id), isNull(album.removedAt)))
        .leftJoin(story, and(eq(photo.storyId, story.id), isNull(story.removedAt)))
        .leftJoin(recipe, and(eq(photo.recipeId, recipe.id), isNull(recipe.removedAt)))
        .where(
          and(
            eq(photoPerson.personId, input.personId),
            isNull(photo.removedAt),
            or(isNotNull(album.id), isNotNull(story.id), isNotNull(recipe.id)),
          ),
        )
        .orderBy(desc(photo.seq));
      return rows.map(
        ({ albumId, albumName, storyId, storyTitle, recipeId, recipeTitle, ...rest }) => ({
          ...rest,
          ...photoUrlsFor(rest.id),
          /** The page of the photo. */
          to: photoPageOf({ id: rest.id, albumId, storyId, recipeId }),
          from: albumName ?? storyTitle ?? recipeTitle,
        }),
      );
    }),

  /** Removes a photo from its album. `restorePhoto` puts it back. */
  removePhoto: memberProcedure
    .input(z.object({ photoId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const removed = await ctx.db
        .update(photo)
        .set({ removedAt: new Date() })
        .where(and(eq(photo.id, input.photoId), isNull(photo.removedAt)))
        .returning({ id: photo.id });
      if (removed.length === 0) {
        throw NO_PHOTO;
      }
      return { done: true };
    }),

  restorePhoto: memberProcedure
    .input(z.object({ photoId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      const restored = await ctx.db
        .update(photo)
        .set({ removedAt: null })
        .where(and(eq(photo.id, input.photoId), isNotNull(photo.removedAt)))
        .returning({ id: photo.id });
      if (restored.length === 0) {
        throw NO_PHOTO;
      }
      return { done: true };
    }),

  /**
   * Shares an album with guests, and gives the link and the password.
   * For an album that is already shared, the link and the password stay the same.
   */
  share: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await getAlbum(ctx.db, input.id);
    if (row.shareToken !== null && row.sharePassword !== null) {
      return {
        link: shareLink(ctx.config.publicUrl, row.shareToken),
        password: row.sharePassword,
      };
    }
    const shareToken = randomBytes(16).toString("base64url");
    const sharePassword = newSharePassword();
    await ctx.db
      .update(album)
      .set({ shareToken, sharePassword, sharedBy: ctx.account.id, sharedAt: new Date() })
      .where(eq(album.id, input.id));
    return { link: shareLink(ctx.config.publicUrl, shareToken), password: sharePassword };
  }),

  /** Makes a new password. Each guest must then type the new password. The link stays the same. */
  newPassword: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const row = await getAlbum(ctx.db, input.id);
    if (row.shareToken === null) {
      throw new TRPCError({ code: "CONFLICT", message: "This album is not shared." });
    }
    const sharePassword = newSharePassword();
    await ctx.db.transaction(async (tx) => {
      await tx.update(album).set({ sharePassword }).where(eq(album.id, input.id));
      await closeForGuests(tx, input.id);
    });
    return { link: shareLink(ctx.config.publicUrl, row.shareToken), password: sharePassword };
  }),

  /** Stops the sharing. The old link does not work again, also if a member shares the album again. */
  stopSharing: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await getAlbum(ctx.db, input.id);
    await ctx.db.transaction(async (tx) => {
      await tx
        .update(album)
        .set({ shareToken: null, sharePassword: null, sharedBy: null, sharedAt: null })
        .where(eq(album.id, input.id));
      await closeForGuests(tx, input.id);
    });
    return { done: true };
  }),
});

const tokenInput = z.object({ token: z.string().min(8).max(64) });

const NO_SHARED_ALBUM = new TRPCError({
  code: "NOT_FOUND",
  message: "This link does not work. Ask the person who sent it for a new link.",
});

async function getSharedAlbum(db: Reader, token: string) {
  const [row] = await db
    .select()
    .from(album)
    .where(and(eq(album.shareToken, token), isNull(album.removedAt)));
  if (row === undefined) {
    throw NO_SHARED_ALBUM;
  }
  return row;
}

/** What a guest can do: open one shared album with its link and its password. */
export const sharedRouter = router({
  /**
   * The album of a link. A visitor who did not type the password gets only the name of
   * the family, so the link alone shows nothing of the album.
   */
  get: publicProcedure.input(tokenInput).query(async ({ ctx, input }) => {
    const row = await getSharedAlbum(ctx.db, input.token);
    const [home] = await ctx.db.select({ name: family.name }).from(family).limit(1);
    const isOpen = ctx.account !== null || (await guestCanSee(ctx.db, ctx.guestToken, row.id));
    return {
      familyName: home?.name ?? null,
      album: isOpen
        ? { name: row.name, date: row.date, photos: await photosForGuest(ctx.db, row.id) }
        : null,
    };
  }),

  /** Checks the password of a guest. After the correct password, the browser of the guest can see the album. */
  open: publicProcedure
    .input(tokenInput.extend({ password: z.string().max(200) }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.limits.sharePasswordByClient.take(`${ctx.clientAddress} ${input.token}`)) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "Too many attempts. Wait 15 minutes, then try again.",
        });
      }
      const row = await getSharedAlbum(ctx.db, input.token);
      const typed = normalizeSharePassword(input.password);
      if (row.sharePassword === null || !secretsMatch(typed, row.sharePassword)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "This password is not correct. Check it with the person who sent the link.",
        });
      }
      const guest = await openForGuest(ctx.db, ctx.guestToken, row.id);
      ctx.setGuestCookie(guest.token, guest.expiresAt);
      return { done: true };
    }),
});

/** A guest does not get the names of the members. */
async function photosForGuest(db: Reader, albumId: string) {
  const rows = await db
    .select({ id: photo.id, width: photo.width, height: photo.height, caption: photo.caption })
    .from(photo)
    .where(and(eq(photo.albumId, albumId), isNull(photo.removedAt)))
    .orderBy(asc(photo.seq));
  return rows.map((row) => ({ ...row, ...photoUrlsFor(row.id) }));
}
