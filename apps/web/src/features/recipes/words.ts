import type { RecipeFields, TreePerson } from "@app/shared";
import type { PhotoView } from "../albums/words.ts";
import type { RecordingView } from "../stories/Recordings.tsx";

/** A recipe in a list: the start of its ingredients and the person whose recipe it is. */
export type RecipeSummary = {
  id: string;
  title: string;
  /** The person on the tree whose recipe it is. Null when it is the recipe of no one person. */
  personId: string | null;
  serves: string;
  excerpt: string;
  createdByName: string | null;
  createdAt: string | Date;
};

/** An earlier version of a recipe. */
export type RecipeVersionView = {
  id: string;
  title: string;
  writtenAt: string | Date;
  writtenByName: string | null;
};

/** One recipe with all that the page shows. */
export type RecipeView = RecipeFields & {
  id: string;
  createdAt: string | Date;
  createdByName: string | null;
  updatedAt: string | Date;
  updatedByName: string | null;
  isChanged: boolean;
  versions: RecipeVersionView[];
  /** The photos that members added to the recipe. */
  photos: PhotoView[];
  /** The sound recordings that members added to the recipe. */
  recordings: RecordingView[];
  /** The stories that the recipe is part of. */
  stories: { id: string; title: string; date: string | null }[];
};

/** The recipes of one person, or the recipes of no one person. */
export type RecipeGroup<T> = { person: TreePerson | null; recipes: T[] };

/**
 * The recipes under the person whose recipes they are. The oldest person is first.
 * The recipes of no one person are last. So are the recipes of a person who is not on the tree now.
 */
export function byCook<T extends Pick<RecipeSummary, "personId" | "title">>(
  recipes: readonly T[],
  people: readonly TreePerson[],
): RecipeGroup<T>[] {
  const byId = new Map(people.map((person) => [person.id, person]));
  const groups = new Map<string, RecipeGroup<T>>();
  for (const recipe of [...recipes].sort((a, b) => a.title.localeCompare(b.title))) {
    const person = recipe.personId === null ? null : (byId.get(recipe.personId) ?? null);
    const key = person?.id ?? "";
    const group = groups.get(key) ?? { person, recipes: [] };
    group.recipes.push(recipe);
    groups.set(key, group);
  }
  // A person with no date of birth is after the people with a date.
  const born = (group: RecipeGroup<T>) => group.person?.birthDate ?? "9999";
  return [...groups.values()].sort((a, b) =>
    a.person === null || b.person === null
      ? Number(a.person === null) - Number(b.person === null)
      : born(a).localeCompare(born(b)) ||
        a.person.givenName.localeCompare(b.person.givenName) ||
        a.person.id.localeCompare(b.person.id),
  );
}

/** How much a recipe makes, as the pages show it. Empty when the member did not say. */
export const makesWords = (serves: string) => (serves === "" ? "" : `Makes: ${serves}`);
