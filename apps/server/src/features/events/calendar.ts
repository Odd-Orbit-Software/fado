import { addDays } from "@app/shared";
import { and, eq, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { event } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "../auth/sessions.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Text for a calendar file: the format gives a meaning to these characters. */
export const escapeText = (text: string) =>
  text
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll(/\r?\n/g, "\\n");

/** A line of a calendar file has 75 bytes at most. A longer line continues on the next line after a space. */
export function fold(line: string) {
  const parts: string[] = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 74) {
    let cut = 74;
    while (Buffer.byteLength(rest.slice(0, cut)) > 74) {
      cut -= 1;
    }
    parts.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  return [...parts, rest].join("\r\n");
}

/** The date of a calendar file: "20270108". */
export const calendarDay = (date: string) => date.replaceAll("-", "");

/** The time of now as a calendar file writes it: "20270108T101500Z". */
export const calendarStamp = (at: Date) => at.toISOString().replaceAll(/[-:]|\.\d+/g, "");

/** Makes a calendar file from the lines of its entries. */
export const calendarOf = (head: readonly string[], entries: readonly string[]) =>
  [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Family site//Events//EN",
    ...head,
    ...entries,
    "END:VCALENDAR",
  ]
    .map(fold)
    .join("\r\n")
    .concat("\r\n");

/**
 * One event as the lines of a calendar file.
 * The time has no time zone: it is the time on the clocks at the place of the event.
 * An event with a time is one hour long in the file, because the family gives no end.
 */
export function eventLines(
  row: Pick<
    typeof event.$inferSelect,
    "id" | "title" | "date" | "time" | "place" | "details" | "updatedAt"
  >,
  url: string,
) {
  const day = calendarDay;
  const stamp = calendarStamp(row.updatedAt);
  const [hours = 0, minutes = 0] = (row.time ?? "").split(":").map(Number);
  const two = (value: number) => String(value).padStart(2, "0");
  // An event that starts at 23:30 ends on the next day.
  const endsNextDay = hours === 23;
  const times =
    row.time === null
      ? [`DTSTART;VALUE=DATE:${day(row.date)}`, `DTEND;VALUE=DATE:${day(addDays(row.date, 1))}`]
      : [
          `DTSTART:${day(row.date)}T${two(hours)}${two(minutes)}00`,
          `DTEND:${day(endsNextDay ? addDays(row.date, 1) : row.date)}T${two((hours + 1) % 24)}${two(minutes)}00`,
        ];
  return [
    "BEGIN:VEVENT",
    `UID:${row.id}@family-site`,
    `DTSTAMP:${stamp}`,
    ...times,
    `SUMMARY:${escapeText(row.title)}`,
    ...(row.place === "" ? [] : [`LOCATION:${escapeText(row.place)}`]),
    `DESCRIPTION:${escapeText([row.details, url].filter((part) => part !== "").join("\n\n"))}`,
    "END:VEVENT",
  ];
}

/** One event as a calendar file. The calendar of a phone or of a computer opens it. */
export const calendarFile = (row: Parameters<typeof eventLines>[0], url: string) =>
  calendarOf([], eventLines(row, url));

/** Adds the route that gives an event as a calendar file. Only a member gets it. */
export function registerEventRoutes(app: FastifyInstance, { db, config }: Services) {
  app.get<{ Params: { id: string } }>("/api/events/:id/calendar.ics", async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    const member = token === undefined ? null : await findAccountBySessionToken(db, token);
    if (member === null) {
      return reply.code(401).send({ error: "Sign in first." });
    }
    const [row] = UUID.test(request.params.id)
      ? await db
          .select()
          .from(event)
          .where(and(eq(event.id, request.params.id), isNull(event.removedAt)))
      : [];
    if (row === undefined) {
      return reply.code(404).send({ error: "This event does not exist." });
    }
    return reply
      .header("content-type", "text/calendar; charset=utf-8")
      .header("content-disposition", 'attachment; filename="event.ics"')
      .header("cache-control", "private, no-store")
      .send(calendarFile(row, `${config.publicUrl}/events/${row.id}`));
  });
}
