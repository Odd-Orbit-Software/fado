import type { StoryFields } from "@app/shared";
import type { PhotoView } from "../albums/words.ts";
import { dateWords } from "../people/words.ts";
import type { RecordingView } from "./Recordings.tsx";

/** A story in a list: the start of its text and the ids of its people. */
export type StorySummary = {
  id: string;
  title: string;
  date: string | null;
  excerpt: string;
  people: string[];
  createdByName: string | null;
  createdAt: string | Date;
};

/** An earlier version of a story. */
export type StoryVersionView = {
  id: string;
  title: string;
  writtenAt: string | Date;
  writtenByName: string | null;
};

/** One story with its full text. */
export type StoryView = StoryFields & {
  id: string;
  createdAt: string | Date;
  createdByName: string | null;
  /** The person on the tree who wrote the story. Null when the writer is not on the tree. */
  createdByPersonId: string | null;
  updatedAt: string | Date;
  updatedByName: string | null;
  isChanged: boolean;
  versions: StoryVersionView[];
  /** The photos that members added to the story. */
  photos: PhotoView[];
  /** The sound recordings that members added to the story. */
  recordings: RecordingView[];
  /** The recipes that are part of the story. */
  recipes: { id: string; title: string }[];
};

/** The year of a story, or null when the family does not know it. */
export const storyYear = (story: { date: string | null }) =>
  story.date === null ? null : Number(story.date.slice(0, 4));

/**
 * The stories in the order of the family history: the oldest first.
 * The stories with no date are last, in the order in which members wrote them.
 */
export function byTime<T extends Pick<StorySummary, "date" | "createdAt">>(stories: readonly T[]) {
  const written = (story: T) => new Date(story.createdAt).getTime();
  return [...stories].sort((a, b) => {
    if (a.date === null || b.date === null) {
      return a.date === b.date ? written(a) - written(b) : a.date === null ? 1 : -1;
    }
    return a.date < b.date ? -1 : a.date > b.date ? 1 : written(a) - written(b);
  });
}

/** A day in words, for example "21 December 2026". */
export const dayWords = (date: string | Date) =>
  new Date(date)
    .toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    .replaceAll(" ", "\u00a0");

/** When a story happened, for example "August 1976". */
export const whenWords = (story: { date: string | null }) =>
  story.date === null ? "" : dateWords(story.date);

/** A list of names in words: "Peg", "Peg and Mick", "Peg, Mick and 2 more". */
export function namesWords(names: readonly string[], most = 3) {
  if (names.length <= 1) {
    return names[0] ?? "";
  }
  if (names.length <= most) {
    return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
  }
  const shown = names.slice(0, most - 1);
  return `${shown.join(", ")} and ${names.length - shown.length} more`;
}
