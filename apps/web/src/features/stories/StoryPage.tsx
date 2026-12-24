import {
  buildKinGraph,
  lifeOf,
  storyParagraphs,
  storyPeople,
  type TreeData,
  type TreePerson,
} from "@app/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageLink } from "../../lib/route.tsx";
import { ButtonLink, uiStyles as ui } from "../../ui/ui.tsx";
import { PhotoGrid, useAddPhotos } from "../albums/Photos.tsx";
import { type CommentActions, Comments } from "../comments/Comments.tsx";
import { PersonRow } from "../people/PersonRow.tsx";
import { dayOf, kinWords, lifeYears } from "../people/words.ts";
import { Linked } from "../recipes/Linked.tsx";
import { type RecordingActions, Recordings } from "./Recordings.tsx";
import styles from "./Stories.module.css";
import { dayWords, type StorySummary, type StoryView, storyYear, whenWords } from "./words.ts";

/** One line about a person of a story: the age in the year of the story, and the relation to the member. */
function personLine(
  person: TreePerson,
  year: number | null,
  kin: string | null,
  today: ReturnType<typeof dayOf>,
) {
  const life = lifeOf(person, today);
  let age = lifeYears(person);
  if (year !== null && life !== null) {
    if (year < life.birthYear) {
      age = `Born ${life.birthYear}`;
    } else if (year <= life.endYear) {
      age = year === life.birthYear ? `Born in ${year}` : `Age\u00a0${year - life.birthYear}`;
    }
  }
  return [age, kin ?? ""].filter((part) => part !== "").join(". ");
}

/**
 * One story. Each linked name goes to the page of the person.
 * Beside the text is the list of the people, each with the trunk of the year of the story.
 * On a wide screen the list stays in view, and the people of the paragraph on the screen are in black.
 */
export function StoryPage({
  story,
  tree,
  viewerPersonId,
  now,
  before,
  after,
  onAddPhoto,
  onAdded,
  recordings,
  comments,
  recipes,
}: {
  story: StoryView;
  tree: TreeData;
  viewerPersonId: string | null;
  now: Date;
  /** The stories before and after this story in the family history. */
  before: StorySummary | null;
  after: StorySummary | null;
  /** Sends one photo to the site. */
  onAddPhoto(photo: File): Promise<void>;
  /** Gets the story again after the last photo. */
  onAdded(): Promise<void>;
  /** What the recordings of the story do. The page has no recordings without it. */
  recordings?: RecordingActions;
  /** The comments of the story. The page has no comments without it. */
  comments?: CommentActions;
  /** The recipes of the family, so a member can make one part of the story. The page has no recipes without it. */
  recipes?: {
    all: readonly { id: string; title: string }[];
    add(recipeId: string): Promise<void>;
    remove(recipeId: string): Promise<void>;
  };
}) {
  const add = useAddPhotos({ onAddPhoto, onAdded });
  const home = `/stories/${story.id}`;
  const today = dayOf(now);
  const year = storyYear(story);
  const graph = useMemo(() => buildKinGraph(tree), [tree]);
  const byId = useMemo(() => new Map(tree.people.map((one) => [one.id, one])), [tree]);
  const paragraphs = useMemo(
    () => storyParagraphs(story.body, story.mentions),
    [story.body, story.mentions],
  );
  const people = storyPeople(story).flatMap((id) => byId.get(id) ?? []);

  // The paragraph that the member reads: the paragraph at one third of the height of the screen.
  const text = useRef<HTMLDivElement>(null);
  const [reading, setReading] = useState(0);
  useEffect(() => {
    const root = text.current;
    if (root === null) {
      return;
    }
    function find() {
      const line = window.innerHeight / 3;
      let found = 0;
      for (const [index, paragraph] of Array.from(root?.children ?? []).entries()) {
        if (paragraph.getBoundingClientRect().top <= line) {
          found = index;
        }
      }
      setReading(found);
    }
    find();
    window.addEventListener("scroll", find, { passive: true });
    window.addEventListener("resize", find);
    return () => {
      window.removeEventListener("scroll", find);
      window.removeEventListener("resize", find);
    };
  }, []);
  const inParagraph = new Set(paragraphs[reading]?.people ?? []);
  // With no linked name in the paragraph, no person is less important than another.
  const lights = inParagraph.size > 0;

  const head = [
    whenWords(story),
    story.createdByName !== null ? `${story.createdByName} wrote this story` : "",
  ].filter((part) => part !== "");

  return (
    <article className={styles.one}>
      <header className={styles.head}>
        <h1 className={ui.title}>{story.title}</h1>
        {head.length > 0 && <p className={styles.when}>{head.join(". ")}.</p>}
      </header>

      <div className={styles.text} ref={text}>
        {paragraphs.map((paragraph, index) => (
          <p
            // biome-ignore lint/suspicious/noArrayIndexKey: the paragraphs of a story have a fixed order.
            key={index}
            className={lights && index === reading ? styles.reading : undefined}
          >
            {paragraph.parts.map((part, at) =>
              part.personId !== null && byId.has(part.personId) ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: the parts of a paragraph have a fixed order.
                <PageLink key={at} to={`/person/${part.personId}`} mark={false}>
                  {part.text}
                </PageLink>
              ) : (
                part.text
              ),
            )}
          </p>
        ))}
      </div>

      {people.length > 0 && (
        <aside className={styles.people}>
          <h2 className={ui.sectionTitle}>In this story</h2>
          {year !== null && (
            <p className={styles.peopleNote}>Each trunk is as large as it was in {year}.</p>
          )}
          <ul>
            {people.map((person) => (
              <li
                key={person.id}
                className={lights && !inParagraph.has(person.id) ? styles.dim : undefined}
              >
                <PersonRow
                  person={person}
                  today={today}
                  inYear={year ?? undefined}
                  text={personLine(person, year, kinWords(graph, viewerPersonId, person), today)}
                />
              </li>
            ))}
          </ul>
        </aside>
      )}

      <section className={styles.photos} aria-labelledby="story-photos">
        <h2 className={ui.sectionTitle} id="story-photos">
          Photos
        </h2>
        {story.photos.length === 0 ? (
          <p className={styles.photosNote}>
            This story has no photos yet. A photo of the people or of the place helps the family to
            see the story.
          </p>
        ) : (
          <PhotoGrid photos={story.photos} toPhoto={(photoId) => `${home}/photo/${photoId}`} />
        )}
        <div className={styles.photosAdd}>{add.button(true)}</div>
        {add.message}
      </section>

      {recordings !== undefined && (
        <Recordings recordings={story.recordings} actions={recordings} />
      )}

      {recipes !== undefined && (story.recipes.length > 0 || recipes.all.length > 0) && (
        <div className={styles.recipes}>
          <Linked
            title="Recipes in this story"
            none="This story has no recipe yet. Add the recipe of the food in the story."
            word="recipe"
            items={story.recipes.map((recipe) => ({
              id: recipe.id,
              to: `/recipes/${recipe.id}`,
              name: recipe.title,
            }))}
            choices={recipes.all
              .filter((one) => !story.recipes.some((recipe) => recipe.id === one.id))
              .map((one) => ({ id: one.id, label: one.title }))}
            onAdd={recipes.add}
            onRemove={recipes.remove}
          />
        </div>
      )}

      {comments !== undefined && (
        <div className={styles.comments}>
          <Comments key={story.id} about="story" actions={comments} />
        </div>
      )}

      <footer className={styles.foot}>
        <p className={ui.note}>
          {story.createdByName ?? "A member"} wrote this story on {dayWords(story.createdAt)}.
          {story.isChanged &&
            ` ${story.updatedByName ?? "A member"} changed it on ${dayWords(story.updatedAt)}.`}
        </p>
        <p>
          <ButtonLink to={`${home}/edit`} plain>
            Change the story
          </ButtonLink>
        </p>
        <nav className={styles.turn} aria-label="Stories of the family history">
          {before !== null && (
            <PageLink to={`/stories/${before.id}`} className={styles.turnLink} mark={false}>
              <span className={styles.turnAbove}>
                The story before{before.date !== null && `, ${storyYear(before)}`}
              </span>
              <b className={styles.turnTitle}>{before.title}</b>
            </PageLink>
          )}
          {after !== null && (
            <PageLink to={`/stories/${after.id}`} className={styles.turnLink} mark={false}>
              <span className={styles.turnAbove}>
                The next story{after.date !== null && `, ${storyYear(after)}`}
              </span>
              <b className={styles.turnTitle}>{after.title}</b>
            </PageLink>
          )}
        </nav>
      </footer>
    </article>
  );
}
