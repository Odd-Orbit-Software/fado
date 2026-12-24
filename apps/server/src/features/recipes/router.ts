import { displayName, recipeExcerpt, recipeFieldsSchema } from "@app/shared";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Database } from "../../db/client.ts";
import {
  account,
  person,
  recipe,
  recipeStory,
  recipeVersion,
  recording,
  story,
} from "../../db/schema.ts";
import { askRecipeMail } from "../../mail/templates.ts";
import { memberProcedure, router } from "../../trpc/trpc.ts";
import { photosOf } from "../albums/router.ts";
import { getSiteName } from "../family/site.ts";
import { recordingUrlFor } from "../media/recording-url.ts";

const idInput = z.object({ id: z.uuid() });
const linkInput = z.object({ recipeId: z.uuid(), storyId: z.uuid() });
const NO_RECIPE = new TRPCError({ code: "NOT_FOUND", message: "This recipe does not exist." });

type Writer = Pick<Database, "select" | "insert" | "update">;

async function getRecipe(db: Pick<Database, "select">, id: string) {
  const [row] = await db
    .select()
    .from(recipe)
    .where(and(eq(recipe.id, id), isNull(recipe.removedAt)));
  if (row === undefined) {
    throw NO_RECIPE;
  }
  return row;
}

/** Keeps the recipe as it is now, before a change. A member can put this version back. */
const keepVersion = (db: Writer, row: typeof recipe.$inferSelect) =>
  db.insert(recipeVersion).values({
    recipeId: row.id,
    title: row.title,
    personId: row.personId,
    note: row.note,
    serves: row.serves,
    ingredients: row.ingredients,
    steps: row.steps,
    writtenBy: row.updatedBy,
    writtenAt: row.updatedAt,
  });

/** The recipes of a story that members did not remove, by name. */
export const recipesOfStory = (db: Pick<Database, "select">, storyId: string) =>
  db
    .select({ id: recipe.id, title: recipe.title })
    .from(recipeStory)
    .innerJoin(recipe, and(eq(recipeStory.recipeId, recipe.id), isNull(recipe.removedAt)))
    .where(eq(recipeStory.storyId, storyId))
    .orderBy(asc(recipe.title));

export const recipeRouter = router({
  /**
   * Asks a member for a recipe. The member gets an email with a link to the form for a recipe.
   * With a person of the tree, the form already has that person as the owner of the recipe.
   */
  ask: memberProcedure
    .input(
      z.object({
        personId: z.uuid().nullable(),
        toAccountId: z.uuid(),
        question: z.string().trim().max(1000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (input.toAccountId === ctx.account.id) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a different member." });
      }
      if (!ctx.limits.askByAccount.take(ctx.account.id)) {
        throw new TRPCError({
          code: "TOO_MANY_REQUESTS",
          message: "You asked many members in a short time. Wait one hour, then try again.",
        });
      }
      const [about] =
        input.personId === null
          ? [null]
          : await ctx.db.select().from(person).where(eq(person.id, input.personId));
      const [to] = await ctx.db.select().from(account).where(eq(account.id, input.toAccountId));
      if (about === undefined || to === undefined) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message:
            about === undefined ? "This person is not on the tree." : "This member is not here.",
        });
      }
      await ctx.mailer.send(
        askRecipeMail({
          to: to.email,
          siteName: await getSiteName(ctx.db),
          byName: ctx.account.name,
          personName: about === null ? null : displayName(about),
          question: input.question,
          url: `${ctx.config.publicUrl}/recipes/new${about === null ? "" : `/of/${about.id}`}`,
        }),
      );
      return { sent: true, toName: to.name };
    }),

  /** Each recipe with the start of its ingredients, by name. */
  list: memberProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: recipe.id,
        title: recipe.title,
        personId: recipe.personId,
        serves: recipe.serves,
        ingredients: recipe.ingredients,
        createdAt: recipe.createdAt,
        createdByName: account.name,
      })
      .from(recipe)
      .leftJoin(account, eq(recipe.createdBy, account.id))
      .where(isNull(recipe.removedAt))
      .orderBy(asc(recipe.title), asc(recipe.createdAt));
    return rows.map(({ ingredients, ...rest }) => ({
      ...rest,
      excerpt: recipeExcerpt(ingredients),
    }));
  }),

  /** One recipe with its photos, its recordings, its stories and its earlier versions. */
  get: memberProcedure.input(idInput).query(async ({ ctx, input }) => {
    const creator = alias(account, "creator");
    const editor = alias(account, "editor");
    const [row] = await ctx.db
      .select({ recipe, createdByName: creator.name, updatedByName: editor.name })
      .from(recipe)
      .leftJoin(creator, eq(recipe.createdBy, creator.id))
      .leftJoin(editor, eq(recipe.updatedBy, editor.id))
      .where(and(eq(recipe.id, input.id), isNull(recipe.removedAt)));
    if (row === undefined) {
      throw NO_RECIPE;
    }
    const versions = await ctx.db
      .select({
        id: recipeVersion.id,
        title: recipeVersion.title,
        writtenAt: recipeVersion.writtenAt,
        writtenByName: account.name,
      })
      .from(recipeVersion)
      .leftJoin(account, eq(recipeVersion.writtenBy, account.id))
      .where(eq(recipeVersion.recipeId, input.id))
      .orderBy(desc(recipeVersion.seq))
      .limit(30);
    const { recipe: one } = row;
    return {
      id: one.id,
      title: one.title,
      personId: one.personId,
      note: one.note,
      serves: one.serves,
      ingredients: one.ingredients,
      steps: one.steps,
      createdAt: one.createdAt,
      createdByName: row.createdByName,
      updatedAt: one.updatedAt,
      updatedByName: row.updatedByName,
      /** True when a member changed the recipe after it was first written. */
      isChanged: versions.length > 0,
      /** The earlier versions, the newest first. */
      versions,
      /** The photos that members added to the recipe. A change of the recipe does not change them. */
      photos: await photosOf(ctx.db, { recipeId: one.id }),
      /** The sound recordings with the recipe, the oldest first. */
      recordings: (
        await ctx.db
          .select({
            id: recording.id,
            name: recording.name,
            createdAt: recording.createdAt,
            addedByName: account.name,
          })
          .from(recording)
          .leftJoin(account, eq(recording.addedBy, account.id))
          .where(and(eq(recording.recipeId, one.id), isNull(recording.removedAt)))
          .orderBy(asc(recording.createdAt))
      ).map((sound) => ({ ...sound, url: recordingUrlFor(sound.id) })),
      /** The stories that the recipe is part of, the oldest first. */
      stories: await ctx.db
        .select({ id: story.id, title: story.title, date: story.date })
        .from(recipeStory)
        .innerJoin(story, and(eq(recipeStory.storyId, story.id), isNull(story.removedAt)))
        .where(eq(recipeStory.recipeId, one.id))
        .orderBy(asc(story.date), asc(story.createdAt)),
    };
  }),

  create: memberProcedure.input(recipeFieldsSchema).mutation(async ({ ctx, input }) => {
    const [created] = await ctx.db
      .insert(recipe)
      .values({ ...input, createdBy: ctx.account.id, updatedBy: ctx.account.id })
      .returning({ id: recipe.id });
    if (created === undefined) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    }
    return created;
  }),

  /** Changes a recipe. The recipe as it was stays as an earlier version. */
  update: memberProcedure
    .input(idInput.extend(recipeFieldsSchema.shape))
    .mutation(async ({ ctx, input }) => {
      const { id, ...fields } = input;
      await ctx.db.transaction(async (tx) => {
        await keepVersion(tx, await getRecipe(tx, id));
        await tx
          .update(recipe)
          .set({ ...fields, updatedBy: ctx.account.id, updatedAt: new Date() })
          .where(eq(recipe.id, id));
      });
      return { done: true };
    }),

  /** Makes an earlier version the recipe again. The recipe as it was stays as a version too. */
  putBack: memberProcedure
    .input(idInput.extend({ versionId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.transaction(async (tx) => {
        const now = await getRecipe(tx, input.id);
        const [version] = await tx
          .select()
          .from(recipeVersion)
          .where(and(eq(recipeVersion.id, input.versionId), eq(recipeVersion.recipeId, input.id)));
        if (version === undefined) {
          throw new TRPCError({ code: "NOT_FOUND", message: "This version does not exist." });
        }
        await keepVersion(tx, now);
        await tx
          .update(recipe)
          .set({
            title: version.title,
            personId: version.personId,
            note: version.note,
            serves: version.serves,
            ingredients: version.ingredients,
            steps: version.steps,
            updatedBy: ctx.account.id,
            updatedAt: new Date(),
          })
          .where(eq(recipe.id, input.id));
      });
      return { done: true };
    }),

  /** Removes a recipe. The recipe stays in the database, so `restore` can put it back. */
  remove: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await getRecipe(ctx.db, input.id);
    await ctx.db.update(recipe).set({ removedAt: new Date() }).where(eq(recipe.id, input.id));
    return { done: true };
  }),

  restore: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const restored = await ctx.db
      .update(recipe)
      .set({ removedAt: null })
      .where(and(eq(recipe.id, input.id), isNotNull(recipe.removedAt)))
      .returning({ id: recipe.id });
    if (restored.length === 0) {
      throw NO_RECIPE;
    }
    return { done: true };
  }),

  /** Makes a recipe part of a story. It does nothing when the recipe is already part of the story. */
  addToStory: memberProcedure.input(linkInput).mutation(async ({ ctx, input }) => {
    await getRecipe(ctx.db, input.recipeId);
    const [found] = await ctx.db
      .select({ id: story.id })
      .from(story)
      .where(and(eq(story.id, input.storyId), isNull(story.removedAt)));
    if (found === undefined) {
      throw new TRPCError({ code: "NOT_FOUND", message: "This story does not exist." });
    }
    await ctx.db
      .insert(recipeStory)
      .values({ ...input, addedBy: ctx.account.id })
      .onConflictDoNothing();
    return { done: true };
  }),

  /** Takes a recipe away from a story. The recipe and the story stay. */
  removeFromStory: memberProcedure.input(linkInput).mutation(async ({ ctx, input }) => {
    await ctx.db
      .delete(recipeStory)
      .where(and(eq(recipeStory.recipeId, input.recipeId), eq(recipeStory.storyId, input.storyId)));
    return { done: true };
  }),
});
