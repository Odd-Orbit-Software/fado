import { addDays, dayOfDate, displayName } from "@app/shared";
import { and, asc, eq, gte, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { account, event, partnership, person } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { getSiteName } from "../family/site.ts";
import { calendarDay, calendarOf, calendarStamp, escapeText, eventLines } from "./calendar.ts";

const isFullDate = (date: string | null): date is string => date !== null && date.length === 10;

/** A day that comes each year, as the lines of a calendar file. */
function yearlyLines(entry: { uid: string; date: string; title: string; text: string }, now: Date) {
  return [
    "BEGIN:VEVENT",
    `UID:${entry.uid}@family-site`,
    `DTSTAMP:${calendarStamp(now)}`,
    `DTSTART;VALUE=DATE:${calendarDay(entry.date)}`,
    `DTEND;VALUE=DATE:${calendarDay(addDays(entry.date, 1))}`,
    "RRULE:FREQ=YEARLY",
    // A birthday does not make the person busy in a work calendar.
    "TRANSP:TRANSPARENT",
    `SUMMARY:${escapeText(entry.title)}`,
    `DESCRIPTION:${escapeText(entry.text)}`,
    "END:VEVENT",
  ];
}

type PersonRow = Pick<
  typeof person.$inferSelect,
  "id" | "givenName" | "familyName" | "knownAs" | "birthDate" | "isLiving"
>;

/**
 * The family calendar as one calendar file: the events from one year before today,
 * and each year the birthdays of the living people and the wedding anniversaries of the
 * living couples. A birthday is in the file only when the tree knows the day of birth.
 */
export function feedFile({
  name,
  events,
  people,
  couples,
  publicUrl,
  now,
}: {
  name: string;
  events: readonly Parameters<typeof eventLines>[0][];
  people: readonly PersonRow[];
  couples: readonly Pick<
    typeof partnership.$inferSelect,
    "id" | "personAId" | "personBId" | "kind" | "startDate" | "endDate"
  >[];
  publicUrl: string;
  now: Date;
}) {
  const living = new Map(people.filter((one) => one.isLiving).map((one) => [one.id, one]));
  const first = (one: PersonRow) => one.knownAs ?? one.givenName;
  const entries = events.flatMap((one) => eventLines(one, `${publicUrl}/events/${one.id}`));
  for (const one of living.values()) {
    if (isFullDate(one.birthDate)) {
      entries.push(
        ...yearlyLines(
          {
            uid: `birthday-${one.id}`,
            date: one.birthDate,
            title: `Birthday of ${displayName(one)}`,
            text: `Born in ${one.birthDate.slice(0, 4)}.\n\n${publicUrl}/person/${one.id}`,
          },
          now,
        ),
      );
    }
  }
  for (const pair of couples) {
    const a = living.get(pair.personAId);
    const b = living.get(pair.personBId);
    if (
      pair.kind === "married" &&
      pair.endDate === null &&
      isFullDate(pair.startDate) &&
      a !== undefined &&
      b !== undefined
    ) {
      entries.push(
        ...yearlyLines(
          {
            uid: `anniversary-${pair.id}`,
            date: pair.startDate,
            title: `Wedding anniversary of ${first(a)} and ${first(b)}`,
            text: `Married in ${pair.startDate.slice(0, 4)}.\n\n${publicUrl}/person/${a.id}`,
          },
          now,
        ),
      );
    }
  }
  return calendarOf(
    [
      `X-WR-CALNAME:${escapeText(name)}`,
      // A calendar program gets the file again after this time.
      "REFRESH-INTERVAL;VALUE=DURATION:PT6H",
      "X-PUBLISHED-TTL:PT6H",
    ],
    entries,
  );
}

/**
 * Adds the route that gives the family calendar to a calendar program.
 * The secret part of the address shows which member the calendar is for. There is no sign-in,
 * because a calendar program cannot sign in.
 */
export function registerFeedRoute(app: FastifyInstance, { db, config }: Services) {
  app.get<{ Params: { file: string } }>("/api/calendar/:file", async (request, reply) => {
    const token = /^([A-Za-z0-9_-]{20,100})\.ics$/.exec(request.params.file)?.[1];
    const [member] =
      token === undefined
        ? []
        : await db.select({ id: account.id }).from(account).where(eq(account.calendarToken, token));
    reply.header("x-robots-tag", "noindex").header("cache-control", "private, no-store");
    if (member === undefined) {
      return reply.code(404).send({ error: "This calendar does not exist." });
    }
    const now = new Date();
    const [events, people, couples] = await Promise.all([
      db
        .select()
        .from(event)
        .where(and(isNull(event.removedAt), gte(event.date, addDays(dayOfDate(now), -365))))
        .orderBy(asc(event.date)),
      db.select().from(person),
      db.select().from(partnership),
    ]);
    return reply
      .header("content-type", "text/calendar; charset=utf-8")
      .header("content-disposition", 'inline; filename="family.ics"')
      .send(
        feedFile({
          name: await getSiteName(db),
          events,
          people,
          couples,
          publicUrl: config.publicUrl,
          now,
        }),
      );
  });
}
