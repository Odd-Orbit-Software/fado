import { displayName, storyExcerpt, storyFieldsSchema, storyPeople } from "@app/shared";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, isNotNull, isNull } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Database } from "../../db/client.ts";
import { account, person, recording, story, storyVersion } from "../../db/schema.ts";
import { askStoryMail } from "../../mail/templates.ts";
import { memberProcedure, router } from "../../trpc/trpc.ts";
import { photosOf } from "../albums/router.ts";
import { getSiteName } from "../family/site.ts";
import { recordingUrlFor } from "../media/recording-url.ts";
import { recipesOfStory } from "../recipes/router.ts";

const idInput = z.object({ id: z.uuid() });
const NO_STORY = new TRPCError({ code: "NOT_FOUND", message: "This story does not exist." });
const NO_RECORDING = new TRPCError({
  code: "NOT_FOUND",
  message: "This recording does not exist.",
});

type Writer = Pick<Database, "select" | "insert" | "update">;

async function getStory(db: Pick<Database, "select">, id: string) {
  const [row] = await db
    .select()
    .from(story)
    .where(and(eq(story.id, id), isNull(story.removedAt)));
  if (row === undefined) {
    throw NO_STORY;
  }
  return row;
}

/** Keeps the story as it is now, before a change. A member can put this version back. */
const keepVersion = (db: Writer, row: typeof story.$inferSelect) =>
  db.insert(storyVersion).values({
    storyId: row.id,
    title: row.title,
    date: row.date,
    body: row.body,
    mentions: row.mentions,
    alsoPeople: row.alsoPeople,
    ignoredNames: row.ignoredNames,
    writtenBy: row.updatedBy,
    writtenAt: row.updatedAt,
  });

export const storyRouter = router({
  /**
   * Asks a member for a story of a person of the tree. The member gets an email with
   * a link to the form for a story, with the person and the year in it.
   */
  ask: memberProcedure
    .input(
      z.object({
        personId: z.uuid(),
        toAccountId: z.uuid(),
        year: z.number().int().min(1000).max(2200).nullable(),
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
      const [about] = await ctx.db.select().from(person).where(eq(person.id, input.personId));
      const [to] = await ctx.db.select().from(account).where(eq(account.id, input.toAccountId));
      if (about === undefined || to === undefined) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message:
            about === undefined ? "This person is not on the tree." : "This member is not here.",
        });
      }
      const year = input.year === null ? "" : `/${input.year}`;
      await ctx.mailer.send(
        askStoryMail({
          to: to.email,
          siteName: await getSiteName(ctx.db),
          byName: ctx.account.name,
          personName: displayName(about),
          year: input.year,
          question: input.question,
          url: `${ctx.config.publicUrl}/stories/new/with/${about.id}${year}`,
        }),
      );
      return { sent: true, toName: to.name };
    }),

  /** Each story with the start of its text and its people. The pages put them in order. */
  list: memberProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: story.id,
        title: story.title,
        date: story.date,
        body: story.body,
        mentions: story.mentions,
        alsoPeople: story.alsoPeople,
        createdAt: story.createdAt,
        createdByName: account.name,
      })
      .from(story)
      .leftJoin(account, eq(story.createdBy, account.id))
      .where(isNull(story.removedAt))
      .orderBy(desc(story.createdAt));
    return rows.map(({ body, mentions, alsoPeople, ...rest }) => ({
      ...rest,
      excerpt: storyExcerpt(body),
      /** The ids of the people of the story. A removed person can be in this list. */
      people: storyPeople({ body, mentions, alsoPeople }),
    }));
  }),

  /** One story with its full text and its earlier versions. */
  get: memberProcedure.input(idInput).query(async ({ ctx, input }) => {
    const creator = alias(account, "creator");
    const editor = alias(account, "editor");
    const [row] = await ctx.db
      .select({
        story,
        createdByName: creator.name,
        createdByPersonId: creator.personId,
        updatedByName: editor.name,
      })
      .from(story)
      .leftJoin(creator, eq(story.createdBy, creator.id))
      .leftJoin(editor, eq(story.updatedBy, editor.id))
      .where(and(eq(story.id, input.id), isNull(story.removedAt)));
    if (row === undefined) {
      throw NO_STORY;
    }
    const versions = await ctx.db
      .select({
        id: storyVersion.id,
        title: storyVersion.title,
        writtenAt: storyVersion.writtenAt,
        writtenByName: account.name,
      })
      .from(storyVersion)
      .leftJoin(account, eq(storyVersion.writtenBy, account.id))
      .where(eq(storyVersion.storyId, input.id))
      .orderBy(desc(storyVersion.seq))
      .limit(30);
    const { story: one } = row;
    return {
      id: one.id,
      title: one.title,
      date: one.date,
      body: one.body,
      mentions: one.mentions,
      alsoPeople: one.alsoPeople,
      ignoredNames: one.ignoredNames,
      createdAt: one.createdAt,
      createdByName: row.createdByName,
      /** The person on the tree who wrote the story. The words “Mam” and “my brother” are relatives of this person. */
      createdByPersonId: row.createdByPersonId,
      updatedAt: one.updatedAt,
      updatedByName: row.updatedByName,
      /** True when a member changed the story after it was first written. */
      isChanged: versions.length > 0,
      /** The earlier versions, the newest first. */
      versions,
      /** The photos that members added to the story. A change of the text does not change them. */
      photos: await photosOf(ctx.db, { storyId: one.id }),
      /** The recipes that are part of the story. */
      recipes: await recipesOfStory(ctx.db, one.id),
      /** The sound recordings with the story, the oldest first. */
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
          .where(and(eq(recording.storyId, one.id), isNull(recording.removedAt)))
          .orderBy(asc(recording.createdAt))
      ).map((row) => ({ ...row, url: recordingUrlFor(row.id) })),
    };
  }),

  /** Removes a recording from its story. `restoreRecording` puts it back. */
  removeRecording: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const removed = await ctx.db
      .update(recording)
      .set({ removedAt: new Date() })
      .where(and(eq(recording.id, input.id), isNull(recording.removedAt)))
      .returning({ id: recording.id });
    if (removed.length === 0) {
      throw NO_RECORDING;
    }
    return { done: true };
  }),

  restoreRecording: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const restored = await ctx.db
      .update(recording)
      .set({ removedAt: null })
      .where(and(eq(recording.id, input.id), isNotNull(recording.removedAt)))
      .returning({ id: recording.id });
    if (restored.length === 0) {
      throw NO_RECORDING;
    }
    return { done: true };
  }),

  create: memberProcedure.input(storyFieldsSchema).mutation(async ({ ctx, input }) => {
    const [created] = await ctx.db
      .insert(story)
      .values({ ...input, createdBy: ctx.account.id, updatedBy: ctx.account.id })
      .returning({ id: story.id });
    if (created === undefined) {
      throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
    }
    return created;
  }),

  /** Changes a story. The story as it was stays as an earlier version. */
  update: memberProcedure
    .input(idInput.extend(storyFieldsSchema.shape))
    .mutation(async ({ ctx, input }) => {
      const { id, ...fields } = input;
      await ctx.db.transaction(async (tx) => {
        await keepVersion(tx, await getStory(tx, id));
        await tx
          .update(story)
          .set({ ...fields, updatedBy: ctx.account.id, updatedAt: new Date() })
          .where(eq(story.id, id));
      });
      return { done: true };
    }),

  /** Makes an earlier version the story again. The story as it was stays as a version too. */
  putBack: memberProcedure
    .input(idInput.extend({ versionId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.transaction(async (tx) => {
        const now = await getStory(tx, input.id);
        const [version] = await tx
          .select()
          .from(storyVersion)
          .where(and(eq(storyVersion.id, input.versionId), eq(storyVersion.storyId, input.id)));
        if (version === undefined) {
          throw new TRPCError({ code: "NOT_FOUND", message: "This version does not exist." });
        }
        await keepVersion(tx, now);
        await tx
          .update(story)
          .set({
            title: version.title,
            date: version.date,
            body: version.body,
            mentions: version.mentions,
            alsoPeople: version.alsoPeople,
            ignoredNames: version.ignoredNames,
            updatedBy: ctx.account.id,
            updatedAt: new Date(),
          })
          .where(eq(story.id, input.id));
      });
      return { done: true };
    }),

  /** Removes a story. The story stays in the database, so `restore` can put it back. */
  remove: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    await getStory(ctx.db, input.id);
    await ctx.db.update(story).set({ removedAt: new Date() }).where(eq(story.id, input.id));
    return { done: true };
  }),

  restore: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const restored = await ctx.db
      .update(story)
      .set({ removedAt: null })
      .where(and(eq(story.id, input.id), isNotNull(story.removedAt)))
      .returning({ id: story.id });
    if (restored.length === 0) {
      throw NO_STORY;
    }
    return { done: true };
  }),
});
