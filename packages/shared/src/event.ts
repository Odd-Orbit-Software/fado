import { z } from "zod";
import type { TreeData } from "./lifeline.ts";
import { displayName } from "./person.ts";

/** One full day in the form "2027-01-16". */
export const dayDateSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Choose the day.")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    // Day 0 of the next month is the last day of this month.
    return (day ?? 0) <= new Date(Date.UTC(year ?? 0, month ?? 0, 0)).getUTCDate();
  }, "This date does not exist.");

/** A time of the day in the form "19:30". */
export const dayTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Give the time as hours and minutes.");

/**
 * What a member writes for a family event.
 * The day and the time are those on the clocks at the place of the event. They have no time zone.
 */
export const eventFieldsSchema = z.object({
  title: z.string().trim().min(1, "Give the event a name.").max(120),
  date: dayDateSchema,
  /** Null when the event has no start time. */
  time: dayTimeSchema.nullable(),
  /** Empty when the family does not know the place yet. */
  place: z.string().trim().max(160),
  details: z.string().trim().max(4000),
});
export type EventFields = z.infer<typeof eventFieldsSchema>;

const atNoon = (date: string) => {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1, 12));
};

const two = (value: number) => String(value).padStart(2, "0");

/** The day of a date on the clock of the member, in the form "2027-01-16". */
export const dayOfDate = (now: Date) =>
  `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;

/** The number of days from `from` to `to`. It is negative when `to` is earlier. */
export const daysBetween = (from: string, to: string) =>
  Math.round((atNoon(to).getTime() - atNoon(from).getTime()) / 86_400_000);

/** The day that is `days` after a day. */
export function addDays(date: string, days: number) {
  const next = new Date(atNoon(date).getTime() + days * 86_400_000);
  return `${next.getUTCFullYear()}-${two(next.getUTCMonth() + 1)}-${two(next.getUTCDate())}`;
}

/**
 * A day in words: "Saturday 16 January 2027".
 * With `today`, a day in the year of today has no year, and today and tomorrow have their names.
 */
export function eventDayWords(date: string, today?: string) {
  if (today !== undefined && date === today) {
    return "Today";
  }
  if (today !== undefined && date === addDays(today, 1)) {
    return "Tomorrow";
  }
  const withYear = today === undefined || date.slice(0, 4) !== today.slice(0, 4);
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...(withYear ? { year: "numeric" } : {}),
    timeZone: "UTC",
  })
    .format(atNoon(date))
    .replace(",", "");
}

/** A time in words: "7:30 pm" and "11 am". */
export function eventTimeWords(time: string) {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  const hour = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour}${minutes === 0 ? "" : `:${two(minutes)}`} ${hours < 12 ? "am" : "pm"}`;
}

/** The day and the time of an event in words: "Saturday 16 January 2027 at 7:30 pm". */
export const eventWhenWords = (event: Pick<EventFields, "date" | "time">, today?: string) =>
  `${eventDayWords(event.date, today)}${event.time === null ? "" : ` at ${eventTimeWords(event.time)}`}`;

/** One entry of the family calendar: an event, a birthday or a wedding anniversary. */
export type FamilyDay<T> = { date: string } & (
  | { kind: "event"; event: T }
  | { kind: "birthday"; personId: string; name: string; age: number; birthYear: number }
  | {
      kind: "anniversary";
      partnershipId: string;
      personIds: [string, string];
      names: [string, string];
      years: number;
    }
);

/** The next time that a day of a year comes, on or after `from`. Null when it does not come in 12 months. */
function nextTime(monthAndDay: string, from: string) {
  const year = Number(from.slice(0, 4));
  for (const inYear of [year, year + 1]) {
    const date = `${inYear}-${monthAndDay}`;
    // 29 February comes only in a leap year.
    if (
      dayDateSchema.safeParse(date).success &&
      date >= from &&
      date < `${year + 1}${from.slice(4)}`
    ) {
      return date;
    }
  }
  return null;
}

const isFullDate = (date: string | null): date is string => date !== null && date.length === 10;

/**
 * The family calendar from one day: the events, and for the 12 months from that day
 * the birthdays of the living people and the wedding anniversaries of the living couples.
 * A birthday is in the list only when the tree knows the day of birth.
 */
export function familyDays<T extends { date: string; time: string | null }>({
  events,
  tree,
  from,
}: {
  events: readonly T[];
  /** Null when the tree is not there. The calendar then has only events. */
  tree: Pick<TreeData, "people" | "partnerships"> | null;
  from: string;
}): FamilyDay<T>[] {
  const days: FamilyDay<T>[] = events
    .filter((event) => event.date >= from)
    .map((event) => ({ kind: "event", date: event.date, event }));
  const living = new Map(
    (tree?.people ?? []).filter((person) => person.isLiving).map((person) => [person.id, person]),
  );
  for (const person of living.values()) {
    const date = isFullDate(person.birthDate) ? nextTime(person.birthDate.slice(5), from) : null;
    const birthYear = Number(person.birthDate?.slice(0, 4));
    if (date !== null && Number(date.slice(0, 4)) > birthYear) {
      days.push({
        kind: "birthday",
        date,
        personId: person.id,
        name: displayName(person),
        age: Number(date.slice(0, 4)) - birthYear,
        birthYear,
      });
    }
  }
  for (const pair of tree?.partnerships ?? []) {
    const a = living.get(pair.personAId);
    const b = living.get(pair.personBId);
    if (pair.kind !== "married" || pair.endDate !== null || a === undefined || b === undefined) {
      continue;
    }
    const date = isFullDate(pair.startDate) ? nextTime(pair.startDate.slice(5), from) : null;
    const years =
      date === null ? 0 : Number(date.slice(0, 4)) - Number(pair.startDate?.slice(0, 4));
    if (date !== null && years > 0) {
      days.push({
        kind: "anniversary",
        date,
        partnershipId: pair.id,
        personIds: [a.id, b.id],
        names: [a.knownAs ?? a.givenName, b.knownAs ?? b.givenName],
        years,
      });
    }
  }
  const order = { event: 0, birthday: 1, anniversary: 2 };
  const timeOf = (day: FamilyDay<T>) => (day.kind === "event" ? (day.event.time ?? "") : "");
  return days.sort(
    (x, y) =>
      x.date.localeCompare(y.date) ||
      order[x.kind] - order[y.kind] ||
      timeOf(x).localeCompare(timeOf(y)),
  );
}
