import { type EventFields, eventTimeWords, eventWhenWords } from "@app/shared";
import type { HomeEvent, HomeLead } from "../home/HomePage.tsx";

/** One event in a list, with the answer of the member. */
export type EventSummary = EventFields & {
  id: string;
  /** The number of members who said that they come. */
  goingCount: number;
  /** Null when the member did not answer. */
  myAnswer: boolean | null;
};

/** One event with the answer of each member. */
export type EventView = EventFields & {
  id: string;
  createdAt: string | Date;
  createdByName: string | null;
  myAnswer: boolean | null;
  going: string[];
  notGoing: string[];
  noAnswer: string[];
};

const atNoon = (date: string) => new Date(`${date}T12:00:00Z`);
const words = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { ...options, timeZone: "UTC" }).format(atNoon(date));

/** The name of the month of a day. It has the year when that is not the year of today. */
export const monthWords = (date: string, today: string) =>
  words(date, {
    month: "long",
    ...(date.slice(0, 4) === today.slice(0, 4) ? {} : { year: "numeric" }),
  });

/** The short name of the day of the week: "Sat". */
export const weekdayWords = (date: string) => words(date, { weekday: "short" });

/** The day of the month as a number. */
export const dayNumber = (date: string) => Number(date.slice(8));

/** How many members come, in words. */
export const goingWords = (count: number) =>
  count === 0 ? "" : count === 1 ? "1 member is going" : `${count} members are going`;

/** The answer of the member, in words. Empty when the member did not answer. */
export const answerWords = (answer: boolean | null) =>
  answer === null ? "" : answer ? "You are going" : "You are not going";

/** The line below the name of an event in a list: the time, the place and who comes. */
export function eventLine(event: EventSummary) {
  const others = event.myAnswer === true ? event.goingCount - 1 : event.goingCount;
  return [
    event.time === null ? "" : eventTimeWords(event.time),
    event.place,
    event.myAnswer === true
      ? others === 0
        ? "You are going"
        : `You and ${others} more are going`
      : [answerWords(event.myAnswer), goingWords(event.goingCount)]
          .filter((part) => part !== "")
          .join(". "),
  ]
    .filter((part) => part !== "")
    .map((part) => `${part}.`)
    .join(" ");
}

/** A list of names as words: "Nora, Seán and Peg". */
export function nameList(names: readonly string[]) {
  if (names.length <= 1) {
    return names[0] ?? "";
  }
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * What the home page shows for the events: the event that comes first as the lead,
 * and the events after it as rows. `birthday` is the lead for the next birthday.
 * The event is the lead when it comes on or before the day of that birthday.
 * An event on the day of the birthday keeps the trunk of the person.
 */
export function homeEvents({
  events,
  today,
  birthday,
  onAnswer,
}: {
  events: readonly EventSummary[];
  /** The day of today, in the form "2027-01-08". */
  today: string;
  birthday: { lead: HomeLead; date: string } | null;
  onAnswer(eventId: string, going: boolean): void;
}): { lead: HomeLead | null; rows: HomeEvent[] } {
  const coming = events.filter((event) => event.date >= today);
  const row = (event: EventSummary): HomeEvent => ({
    id: event.id,
    name: event.title,
    when: eventWhenWords(event, today),
  });
  const [first] = coming;
  if (first === undefined || (birthday !== null && birthday.date < first.date)) {
    return { lead: birthday?.lead ?? null, rows: coming.map(row) };
  }
  const isParty = birthday !== null && birthday.date === first.date;
  const others = first.myAnswer === true ? first.goingCount - 1 : first.goingCount;
  const text = [
    first.place,
    first.myAnswer === true && others > 0 ? `${others} more are going` : goingWords(others),
    isParty ? birthday.lead.name : "",
  ].filter((part) => part !== "");
  return {
    lead: {
      when: eventWhenWords(first, today),
      name: first.title,
      text: text.map((part) => `${part}.`).join(" "),
      trunk: isParty ? birthday.lead.trunk : null,
      to: `/events/${first.id}`,
      answer: first.myAnswer,
      onAnswer: (going) => onAnswer(first.id, going),
    },
    rows: coming.slice(1).map(row),
  };
}
