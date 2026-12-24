import { type EventFields, eventFieldsSchema } from "@app/shared";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, isNotNull, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../../db/client.ts";
import { account, event, eventAnswer } from "../../db/schema.ts";
import type { Mail } from "../../mail/mailer.ts";
import { cancelledEventMail, changedEventMail, newEventMail } from "../../mail/templates.ts";
import { newToken } from "../../security/tokens.ts";
import { type Context, memberProcedure, router } from "../../trpc/trpc.ts";
import { getSiteName } from "../family/site.ts";
import { feedUrlFor } from "./feed-url.ts";

const idInput = z.object({ id: z.uuid() });
/** True when the member wants the family to get an email about the action. */
const tell = z.object({ tell: z.boolean() });
const NO_EVENT = new TRPCError({ code: "NOT_FOUND", message: "This event does not exist." });

async function getEvent(db: Pick<Database, "select">, id: string) {
  const [row] = await db
    .select()
    .from(event)
    .where(and(eq(event.id, id), isNull(event.removedAt)));
  if (row === undefined) {
    throw NO_EVENT;
  }
  return row;
}

const fieldsOf = (row: typeof event.$inferSelect): EventFields => ({
  title: row.title,
  date: row.date,
  time: row.time,
  place: row.place,
  details: row.details,
});

/** The addresses that each email about an event needs. */
export const eventUrls = (publicUrl: string, id: string) => ({
  url: `${publicUrl}/events/${id}`,
  settingsUrl: `${publicUrl}/you`,
});

/**
 * Sends an email about an event to each member who wants those emails, after the server answered.
 * The member who did the action gets no email.
 */
function tellFamily(
  ctx: Pick<Context, "db" | "mailer" | "later"> & { account: { id: string } },
  make: (to: string, siteName: string) => Mail,
) {
  ctx.later(async () => {
    const siteName = await getSiteName(ctx.db);
    const members = await ctx.db
      .select({ email: account.email })
      .from(account)
      .where(and(eq(account.eventMail, true), ne(account.id, ctx.account.id)));
    for (const member of members) {
      await ctx.mailer.send(make(member.email, siteName));
    }
  });
}

export const eventRouter = router({
  /** Each event that is not cancelled, in the order of the days, with the answer of the member. */
  list: memberProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select()
      .from(event)
      .where(isNull(event.removedAt))
      .orderBy(asc(event.date), asc(event.time), asc(event.createdAt));
    const answers = await ctx.db
      .select({ eventId: eventAnswer.eventId, accountId: eventAnswer.accountId })
      .from(eventAnswer)
      .where(eq(eventAnswer.going, true));
    const mine = await ctx.db
      .select({ eventId: eventAnswer.eventId, going: eventAnswer.going })
      .from(eventAnswer)
      .where(eq(eventAnswer.accountId, ctx.account.id));
    return rows.map((row) => ({
      id: row.id,
      ...fieldsOf(row),
      /** The number of members who said that they come. */
      goingCount: answers.filter((one) => one.eventId === row.id).length,
      /** Null when the member did not answer. */
      myAnswer: mine.find((one) => one.eventId === row.id)?.going ?? null,
    }));
  }),

  /** One event with the answer of each member. */
  get: memberProcedure.input(idInput).query(async ({ ctx, input }) => {
    const row = await getEvent(ctx.db, input.id);
    const members = await ctx.db
      .select({ id: account.id, name: account.name, going: eventAnswer.going })
      .from(account)
      .leftJoin(
        eventAnswer,
        and(eq(eventAnswer.accountId, account.id), eq(eventAnswer.eventId, row.id)),
      )
      .orderBy(asc(account.name));
    const names = (going: boolean | null) =>
      members.filter((one) => one.going === going).map((one) => one.name);
    return {
      id: row.id,
      ...fieldsOf(row),
      createdAt: row.createdAt,
      createdByName: members.find((one) => one.id === row.createdBy)?.name ?? null,
      myAnswer: members.find((one) => one.id === ctx.account.id)?.going ?? null,
      going: names(true),
      notGoing: names(false),
      noAnswer: names(null),
    };
  }),

  create: memberProcedure
    .input(eventFieldsSchema.extend(tell.shape))
    .mutation(async ({ ctx, input }) => {
      const { tell: isTold, ...fields } = input;
      const [created] = await ctx.db
        .insert(event)
        .values({ ...fields, createdBy: ctx.account.id, updatedBy: ctx.account.id })
        .returning({ id: event.id });
      if (created === undefined) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
      }
      // The member who plans an event comes to it.
      await ctx.db
        .insert(eventAnswer)
        .values({ eventId: created.id, accountId: ctx.account.id, going: true });
      if (isTold) {
        tellFamily(ctx, (to, siteName) =>
          newEventMail({
            to,
            siteName,
            byName: ctx.account.name,
            event: fields,
            ...eventUrls(ctx.config.publicUrl, created.id),
          }),
        );
      }
      return { id: created.id };
    }),

  update: memberProcedure
    .input(eventFieldsSchema.extend(idInput.shape).extend(tell.shape))
    .mutation(async ({ ctx, input }) => {
      const { id, tell: isTold, ...fields } = input;
      const before = await getEvent(ctx.db, id);
      await ctx.db
        .update(event)
        .set({
          ...fields,
          updatedBy: ctx.account.id,
          updatedAt: new Date(),
          // An event on a new day gets a new reminder.
          ...(before.date === fields.date ? {} : { reminderSentAt: null }),
        })
        .where(eq(event.id, id));
      if (isTold) {
        tellFamily(ctx, (to, siteName) =>
          changedEventMail({
            to,
            siteName,
            byName: ctx.account.name,
            event: fields,
            ...eventUrls(ctx.config.publicUrl, id),
          }),
        );
      }
      return { id };
    }),

  /** Cancels an event. The row stays, so a member can put the event back. */
  remove: memberProcedure.input(idInput.extend(tell.shape)).mutation(async ({ ctx, input }) => {
    const row = await getEvent(ctx.db, input.id);
    await ctx.db.update(event).set({ removedAt: new Date() }).where(eq(event.id, input.id));
    if (input.tell) {
      tellFamily(ctx, (to, siteName) =>
        cancelledEventMail({
          to,
          siteName,
          byName: ctx.account.name,
          event: fieldsOf(row),
          settingsUrl: eventUrls(ctx.config.publicUrl, row.id).settingsUrl,
        }),
      );
    }
    return { id: input.id };
  }),

  /** Puts a cancelled event back, with the answers that it had. */
  restore: memberProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const restored = await ctx.db
      .update(event)
      .set({ removedAt: null })
      .where(and(eq(event.id, input.id), isNotNull(event.removedAt)))
      .returning({ id: event.id });
    if (restored.length === 0) {
      throw NO_EVENT;
    }
    return { id: input.id };
  }),

  /** The address of the family calendar of the member, for a calendar program. Null for none. */
  feed: memberProcedure.query(async ({ ctx }) => {
    const [mine] = await ctx.db
      .select({ token: account.calendarToken })
      .from(account)
      .where(eq(account.id, ctx.account.id));
    const token = mine?.token ?? null;
    return { url: token === null ? null : feedUrlFor(ctx.config.publicUrl, token) };
  }),

  /** Makes a new address for the family calendar of the member. An older address stops. */
  makeFeed: memberProcedure.mutation(async ({ ctx }) => {
    const { token } = newToken();
    await ctx.db
      .update(account)
      .set({ calendarToken: token })
      .where(eq(account.id, ctx.account.id));
    return { url: feedUrlFor(ctx.config.publicUrl, token) };
  }),

  /** Stops the address of the family calendar of the member. */
  stopFeed: memberProcedure.mutation(async ({ ctx }) => {
    await ctx.db.update(account).set({ calendarToken: null }).where(eq(account.id, ctx.account.id));
    return { url: null };
  }),

  /** Keeps the answer of the member: comes, does not come, or no answer. */
  answer: memberProcedure
    .input(idInput.extend({ going: z.boolean().nullable() }))
    .mutation(async ({ ctx, input }) => {
      await getEvent(ctx.db, input.id);
      const mine = and(
        eq(eventAnswer.eventId, input.id),
        eq(eventAnswer.accountId, ctx.account.id),
      );
      if (input.going === null) {
        await ctx.db.delete(eventAnswer).where(mine);
      } else {
        await ctx.db
          .insert(eventAnswer)
          .values({ eventId: input.id, accountId: ctx.account.id, going: input.going })
          .onConflictDoUpdate({
            target: [eventAnswer.eventId, eventAnswer.accountId],
            set: { going: input.going, answeredAt: new Date() },
          });
      }
      return { going: input.going };
    }),
});
