import { TRPCError } from "@trpc/server";
import { and, asc, eq, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { account, album, comment, photo, recipe, story } from "../../db/schema.ts";
import { memberProcedure, router } from "../../trpc/trpc.ts";

/** A comment has this number of characters at most. */
export const MAX_COMMENT = 2000;

/** The photo, the story or the recipe that a comment is on. */
const homeInput = z.union([
  z.object({ photoId: z.uuid() }).strict(),
  z.object({ storyId: z.uuid() }).strict(),
  z.object({ recipeId: z.uuid() }).strict(),
]);

const bodySchema = z
  .string()
  .trim()
  .min(1, "Type a comment.")
  .max(
    MAX_COMMENT,
    `A comment can have ${MAX_COMMENT.toLocaleString("en-GB")} characters at most.`,
  );

export const commentRouter = router({
  /** The comments on a photo, on a story or on a recipe, the oldest first. */
  list: memberProcedure.input(homeInput).query(async ({ ctx, input }) => {
    const rows = await ctx.db
      .select({
        id: comment.id,
        body: comment.body,
        createdAt: comment.createdAt,
        createdBy: comment.createdBy,
        byName: account.name,
      })
      .from(comment)
      .leftJoin(account, eq(comment.createdBy, account.id))
      .where(
        "photoId" in input
          ? eq(comment.photoId, input.photoId)
          : "storyId" in input
            ? eq(comment.storyId, input.storyId)
            : eq(comment.recipeId, input.recipeId),
      )
      .orderBy(asc(comment.createdAt), asc(comment.id));
    return rows.map(({ createdBy, ...rest }) => ({
      ...rest,
      /** The member who wrote a comment can remove it, and so can an admin. */
      canRemove: createdBy === ctx.account.id || ctx.account.role === "admin",
    }));
  }),

  add: memberProcedure
    .input(z.object({ on: homeInput, body: bodySchema }))
    .mutation(async ({ ctx, input }) => {
      const { on } = input;
      // The photo, the story or the recipe must be on the site.
      const [home] =
        "photoId" in on
          ? await ctx.db
              .select({ id: photo.id })
              .from(photo)
              .leftJoin(album, and(eq(photo.albumId, album.id), isNull(album.removedAt)))
              .leftJoin(story, and(eq(photo.storyId, story.id), isNull(story.removedAt)))
              .leftJoin(recipe, and(eq(photo.recipeId, recipe.id), isNull(recipe.removedAt)))
              .where(
                and(
                  eq(photo.id, on.photoId),
                  isNull(photo.removedAt),
                  or(
                    eq(album.id, photo.albumId),
                    eq(story.id, photo.storyId),
                    eq(recipe.id, photo.recipeId),
                  ),
                ),
              )
          : "storyId" in on
            ? await ctx.db
                .select({ id: story.id })
                .from(story)
                .where(and(eq(story.id, on.storyId), isNull(story.removedAt)))
            : await ctx.db
                .select({ id: recipe.id })
                .from(recipe)
                .where(and(eq(recipe.id, on.recipeId), isNull(recipe.removedAt)));
      if (home === undefined) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `This ${"photoId" in on ? "photo" : "storyId" in on ? "story" : "recipe"} does not exist.`,
        });
      }
      const [created] = await ctx.db
        .insert(comment)
        .values({ ...on, body: input.body, createdBy: ctx.account.id })
        .returning({ id: comment.id });
      if (created === undefined) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      }
      return { id: created.id };
    }),

  /** Removes a comment. Only the member who wrote it and an admin can do this. */
  remove: memberProcedure.input(z.object({ id: z.uuid() })).mutation(async ({ ctx, input }) => {
    const [row] = await ctx.db.select().from(comment).where(eq(comment.id, input.id));
    if (row === undefined) {
      throw new TRPCError({ code: "NOT_FOUND", message: "This comment does not exist." });
    }
    if (row.createdBy !== ctx.account.id && ctx.account.role !== "admin") {
      throw new TRPCError({
        code: "FORBIDDEN",
        message: "Only the member who wrote the comment can remove it.",
      });
    }
    await ctx.db.delete(comment).where(eq(comment.id, input.id));
    return { done: true };
  }),
});
