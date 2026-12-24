import { rm } from "node:fs/promises";
import path from "node:path";
import { TRPCError } from "@trpc/server";
import { and, count, desc, eq, isNotNull, isNull, ne, or } from "drizzle-orm";
import { z } from "zod";
import { album, event, photo, recipe, recording, story } from "../../db/schema.ts";
import { adminProcedure, router } from "../../trpc/trpc.ts";

const itemInput = z.object({
  kind: z.enum(["album", "photo", "story", "recipe", "event", "recording"]),
  id: z.uuid(),
});

const NOT_HERE = new TRPCError({
  code: "NOT_FOUND",
  message: "This is not with the removed things any more.",
});

const tables = { album, photo, story, recipe, event, recording };

/**
 * The removed things. A member removes an album, a photo, a story, a recipe or an event, and the site
 * keeps it. An admin sees the removed things here, puts one back, or deletes it for ever.
 */
export const binRouter = router({
  list: adminProcedure.query(async ({ ctx }) => {
    const [albums, photos, stories, events, recordings, recipes] = await Promise.all([
      ctx.db
        .select({
          id: album.id,
          name: album.name,
          date: album.date,
          removedAt: album.removedAt,
          photos: count(photo.id),
        })
        .from(album)
        .leftJoin(photo, eq(photo.albumId, album.id))
        .where(isNotNull(album.removedAt))
        .groupBy(album.id)
        .orderBy(desc(album.removedAt)),
      // A photo of a removed album, story or recipe is part of that album, story or recipe.
      ctx.db
        .select({
          id: photo.id,
          caption: photo.caption,
          removedAt: photo.removedAt,
          albumName: album.name,
          storyTitle: story.title,
          recipeTitle: recipe.title,
        })
        .from(photo)
        .leftJoin(album, eq(photo.albumId, album.id))
        .leftJoin(story, eq(photo.storyId, story.id))
        .leftJoin(recipe, eq(photo.recipeId, recipe.id))
        .where(
          and(
            isNotNull(photo.removedAt),
            or(
              and(isNotNull(photo.albumId), isNull(album.removedAt)),
              and(isNotNull(photo.storyId), isNull(story.removedAt)),
              and(isNotNull(photo.recipeId), isNull(recipe.removedAt)),
            ),
          ),
        )
        .orderBy(desc(photo.removedAt)),
      ctx.db
        .select({ id: story.id, title: story.title, date: story.date, removedAt: story.removedAt })
        .from(story)
        .where(isNotNull(story.removedAt))
        .orderBy(desc(story.removedAt)),
      ctx.db
        .select({ id: event.id, title: event.title, date: event.date, removedAt: event.removedAt })
        .from(event)
        .where(isNotNull(event.removedAt))
        .orderBy(desc(event.removedAt)),
      // A recording of a removed story or recipe is part of that story or recipe.
      ctx.db
        .select({
          id: recording.id,
          name: recording.name,
          removedAt: recording.removedAt,
          storyTitle: story.title,
          recipeTitle: recipe.title,
        })
        .from(recording)
        .leftJoin(story, and(eq(recording.storyId, story.id), isNull(story.removedAt)))
        .leftJoin(recipe, and(eq(recording.recipeId, recipe.id), isNull(recipe.removedAt)))
        .where(
          and(
            isNotNull(recording.removedAt),
            or(eq(story.id, recording.storyId), eq(recipe.id, recording.recipeId)),
          ),
        )
        .orderBy(desc(recording.removedAt)),
      ctx.db
        .select({ id: recipe.id, title: recipe.title, removedAt: recipe.removedAt })
        .from(recipe)
        .where(isNotNull(recipe.removedAt))
        .orderBy(desc(recipe.removedAt)),
    ]);
    return {
      albums,
      photos: photos.map(({ albumName, storyTitle, recipeTitle, ...rest }) => ({
        ...rest,
        from: albumName ?? storyTitle ?? recipeTitle ?? "",
        /** Where the photo was: in an album, with a story or with a recipe. */
        home:
          albumName !== null
            ? ("album" as const)
            : storyTitle !== null
              ? ("story" as const)
              : ("recipe" as const),
        // Only an admin gets the picture of a removed photo.
        smallUrl: `/api/media/photo/${rest.id}/small?removed=1`,
      })),
      stories,
      recipes,
      events,
      recordings: recordings.map(({ storyTitle, recipeTitle, ...rest }) => ({
        ...rest,
        from: storyTitle ?? recipeTitle ?? "",
        /** Where the recording was: with a story or with a recipe. */
        home: storyTitle !== null ? ("story" as const) : ("recipe" as const),
      })),
    };
  }),

  /** Puts a removed thing back on the site. */
  putBack: adminProcedure.input(itemInput).mutation(async ({ ctx, input }) => {
    const table = tables[input.kind];
    const restored = await ctx.db
      .update(table)
      .set({ removedAt: null })
      .where(and(eq(table.id, input.id), isNotNull(table.removedAt)))
      .returning({ id: table.id });
    if (restored.length === 0) {
      throw NOT_HERE;
    }
    return { done: true };
  }),

  /**
   * Deletes a removed thing from the database and from the media folder. Nobody can put it back.
   * Only a thing that a member removed before can go this way.
   */
  deleteForEver: adminProcedure.input(itemInput).mutation(async ({ ctx, input }) => {
    const mediaRoot = path.resolve(ctx.config.mediaDir);
    const table = tables[input.kind];
    const [found] = await ctx.db
      .select({ id: table.id })
      .from(table)
      .where(and(eq(table.id, input.id), isNotNull(table.removedAt)));
    if (found === undefined) {
      throw NOT_HERE;
    }

    if (input.kind === "photo") {
      const [gone] = await ctx.db.delete(photo).where(eq(photo.id, input.id)).returning();
      if (gone !== undefined) {
        // Two photos with the same contents in one album use the same files.
        const [twin] = await ctx.db
          .select({ id: photo.id })
          .from(photo)
          .where(and(eq(photo.path, gone.path), ne(photo.id, gone.id)));
        if (twin === undefined) {
          await Promise.all(
            [gone.path, gone.smallPath].map((file) =>
              rm(path.join(mediaRoot, file), { force: true }),
            ),
          );
        }
      }
      return { done: true };
    }

    if (input.kind === "recording") {
      const [gone] = await ctx.db.delete(recording).where(eq(recording.id, input.id)).returning();
      if (gone !== undefined) {
        // Two recordings with the same contents with one story use the same file.
        const [twin] = await ctx.db
          .select({ id: recording.id })
          .from(recording)
          .where(eq(recording.path, gone.path));
        if (twin === undefined) {
          await rm(path.join(mediaRoot, gone.path), { force: true });
        }
      }
      return { done: true };
    }

    // The database also deletes the photos, the versions and the answers of the thing.
    await ctx.db.delete(table).where(eq(table.id, input.id));
    if (input.kind === "album" || input.kind === "story" || input.kind === "recipe") {
      await rm(path.join(mediaRoot, input.kind, input.id), { recursive: true, force: true });
    }
    return { done: true };
  }),
});
