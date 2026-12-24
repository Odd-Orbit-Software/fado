import { displayName } from "@app/shared";
import { and, asc, desc, eq, isNull, or, type SQL, sql } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { z } from "zod";
import { album, event, person, photo, recipe, story } from "../../db/schema.ts";
import { memberProcedure, router } from "../../trpc/trpc.ts";
import { photoUrlsFor } from "../albums/photo-url.ts";
import { photoPageOf } from "../albums/router.ts";

/** The search gives this number of results of each kind at most. */
const MOST = 8;

const ACCENTS = "áàâäãåāçéèêëēíìîïīñóòôöõōúùûüūýÿ";
const PLAIN = "aaaaaaaceeeeeiiiiinoooooouuuuuyy";

/** Small letters with no accents, so that "sean" finds "Seán". The text keeps its length. */
export function fold(text: string) {
  return Array.from(text.toLowerCase())
    .map((letter) => letter.normalize("NFD")[0] ?? letter)
    .join("");
}

/** The words of what the member typed. A word of one letter finds too much. */
export function searchWords(text: string) {
  return fold(text)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length >= 2)
    .slice(0, 6);
}

const folded = (column: AnyPgColumn | SQL) =>
  sql`translate(lower(coalesce(${column}, '')), ${ACCENTS}, ${PLAIN})`;

/** True when the text of the columns has each word. */
function hasWords(words: string[], ...columns: (AnyPgColumn | SQL)[]) {
  const text = sql.join(
    columns.map((column) => folded(column)),
    sql` || ' ' || `,
  );
  return and(
    ...words.map(
      (word) => sql`${text} like ${`%${word.replace(/[\\%_]/g, (sign) => `\\${sign}`)}%`}`,
    ),
  );
}

/** The part of a story around the first word that the member looked for. */
export function snippet(body: string, words: string[]) {
  const plain = body.replace(/\s+/g, " ").trim();
  const at = Math.max(
    0,
    Math.min(
      ...words.map((word) => fold(plain).indexOf(word)).filter((index) => index >= 0),
      plain.length,
    ),
  );
  const letters = Array.from(plain);
  if (letters.length <= 140) {
    return plain;
  }
  let start = Math.max(0, Math.min(at === plain.length ? 0 : at - 40, letters.length - 140));
  // The part starts at the start of a word.
  while (start > 0 && letters[start - 1] !== " ") {
    start -= 1;
  }
  const part = letters.slice(start, start + 140).join("");
  const end = start + 140 < letters.length ? part.replace(/\s+\S*$/, "") : part;
  return `${start > 0 ? "…" : ""}${end}${start + 140 < letters.length ? "…" : ""}`;
}

export const searchRouter = router({
  /** Looks for the words in the people, the stories, the recipes, the albums, the photos and the events. */
  find: memberProcedure
    .input(z.object({ text: z.string().max(100) }))
    .query(async ({ ctx, input }) => {
      const words = searchWords(input.text);
      if (words.length === 0) {
        return { people: [], stories: [], recipes: [], albums: [], photos: [], events: [] };
      }
      const [allPeople, stories, albums, photos, events, recipes] = await Promise.all([
        // A family tree is small, so the server looks at each person.
        ctx.db.select().from(person),
        ctx.db
          .select({ id: story.id, title: story.title, date: story.date, body: story.body })
          .from(story)
          .where(and(isNull(story.removedAt), hasWords(words, story.title, story.body)))
          .orderBy(asc(story.date), asc(story.createdAt))
          .limit(MOST),
        ctx.db
          .select({ id: album.id, name: album.name, date: album.date })
          .from(album)
          .where(and(isNull(album.removedAt), hasWords(words, album.name)))
          .orderBy(desc(album.updatedAt))
          .limit(MOST),
        ctx.db
          .select({
            id: photo.id,
            caption: photo.caption,
            albumId: photo.albumId,
            storyId: photo.storyId,
            albumName: album.name,
            storyTitle: story.title,
            recipeId: photo.recipeId,
            recipeTitle: recipe.title,
          })
          .from(photo)
          .leftJoin(album, and(eq(photo.albumId, album.id), isNull(album.removedAt)))
          .leftJoin(story, and(eq(photo.storyId, story.id), isNull(story.removedAt)))
          .leftJoin(recipe, and(eq(photo.recipeId, recipe.id), isNull(recipe.removedAt)))
          .where(
            and(
              isNull(photo.removedAt),
              or(
                eq(album.id, photo.albumId),
                eq(story.id, photo.storyId),
                eq(recipe.id, photo.recipeId),
              ),
              hasWords(words, photo.caption),
            ),
          )
          .orderBy(desc(photo.seq))
          .limit(MOST),
        ctx.db
          .select({ id: event.id, title: event.title, date: event.date, time: event.time })
          .from(event)
          .where(
            and(isNull(event.removedAt), hasWords(words, event.title, event.place, event.details)),
          )
          .orderBy(desc(event.date))
          .limit(MOST),
        // The words can be in the name, in the note, in an ingredient or in a step.
        ctx.db
          .select({
            id: recipe.id,
            title: recipe.title,
            note: recipe.note,
            ingredients: recipe.ingredients,
            steps: recipe.steps,
          })
          .from(recipe)
          .where(
            and(
              isNull(recipe.removedAt),
              hasWords(
                words,
                recipe.title,
                recipe.note,
                sql`${recipe.ingredients}::text`,
                sql`${recipe.steps}::text`,
              ),
            ),
          )
          .orderBy(asc(recipe.title))
          .limit(MOST),
      ]);

      const people = allPeople
        .filter((one) => {
          const names = fold(
            [one.givenName, one.familyName, one.birthFamilyName, one.knownAs].join(" "),
          );
          return words.every((word) => names.includes(word));
        })
        .sort((a, b) => displayName(a).localeCompare(displayName(b)))
        .slice(0, MOST)
        .map((one) => ({
          id: one.id,
          name: displayName(one),
          birthDate: one.birthDate,
          deathDate: one.deathDate,
          isLiving: one.isLiving,
        }));

      return {
        people,
        stories: stories.map(({ body, ...rest }) => ({ ...rest, text: snippet(body, words) })),
        recipes: recipes.map(({ note, ingredients, steps, ...rest }) => ({
          ...rest,
          text: snippet([note, ingredients.join(", "), steps.join(" ")].join(" "), words),
        })),
        albums,
        photos: photos.map((one) => ({
          id: one.id,
          caption: one.caption ?? "",
          to: photoPageOf(one),
          from: one.albumName ?? one.storyTitle ?? one.recipeTitle ?? "",
          smallUrl: photoUrlsFor(one.id).smallUrl,
        })),
        events,
      };
    }),
});
