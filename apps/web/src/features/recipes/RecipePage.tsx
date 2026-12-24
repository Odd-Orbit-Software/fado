import { buildKinGraph, displayName, type TreeData } from "@app/shared";
import { useMemo } from "react";
import { ButtonLink, uiStyles as ui } from "../../ui/ui.tsx";
import { PhotoGrid, useAddPhotos } from "../albums/Photos.tsx";
import { type CommentActions, Comments } from "../comments/Comments.tsx";
import { PersonRow } from "../people/PersonRow.tsx";
import { dayOf, kinWords, lifeYears } from "../people/words.ts";
import { type RecordingActions, Recordings } from "../stories/Recordings.tsx";
import { byTime, dayWords, type StorySummary, storyYear } from "../stories/words.ts";
import { Linked } from "./Linked.tsx";
import styles from "./Recipes.module.css";
import { makesWords, type RecipeView } from "./words.ts";

/**
 * One recipe. The steps are the text of the page. Beside them is the person whose recipe it is
 * and the list of the ingredients. On a wide screen that list stays in view.
 */
export function RecipePage({
  recipe,
  tree,
  stories,
  viewerPersonId,
  now,
  onAddPhoto,
  onAdded,
  recordings,
  comments,
  onAddToStory,
  onRemoveFromStory,
}: {
  recipe: RecipeView;
  tree: TreeData;
  /** The stories of the family, so a member can make the recipe part of a story. */
  stories: readonly StorySummary[];
  viewerPersonId: string | null;
  now: Date;
  /** Sends one photo to the site. */
  onAddPhoto(photo: File): Promise<void>;
  /** Gets the recipe again after the last photo. */
  onAdded(): Promise<void>;
  /** What the recordings of the recipe do. The page has no recordings without it. */
  recordings?: RecordingActions;
  /** The comments of the recipe. The page has no comments without it. */
  comments?: CommentActions;
  onAddToStory(storyId: string): Promise<void>;
  onRemoveFromStory(storyId: string): Promise<void>;
}) {
  const add = useAddPhotos({ onAddPhoto, onAdded });
  const home = `/recipes/${recipe.id}`;
  const graph = useMemo(() => buildKinGraph(tree), [tree]);
  const person = tree.people.find((one) => one.id === recipe.personId) ?? null;
  const facts = [
    person === null ? "A recipe of the family" : `The recipe of ${displayName(person)}`,
    makesWords(recipe.serves),
  ].filter((part) => part !== "");
  const paragraphs = recipe.note.split(/\n\s*\n/).filter((part) => part.trim() !== "");
  const linked = new Set(recipe.stories.map((story) => story.id));

  return (
    <article className={styles.one}>
      <header className={styles.head}>
        <h1 className={ui.title}>{recipe.title}</h1>
        <p className={styles.facts}>{facts.join(". ")}.</p>
      </header>

      {paragraphs.length > 0 && (
        <div className={styles.note}>
          {paragraphs.map((paragraph, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the paragraphs of a note have a fixed order.
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      )}

      <aside className={styles.aside}>
        {person !== null && (
          <div className={styles.owner}>
            <PersonRow
              person={person}
              today={dayOf(now)}
              text={[kinWords(graph, viewerPersonId, person) ?? "", lifeYears(person)]
                .filter((part) => part !== "")
                .join(". ")}
            />
          </div>
        )}
        <h2 className={ui.sectionTitle}>Ingredients</h2>
        <ul className={styles.ingredients}>
          {recipe.ingredients.map((ingredient, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the ingredients of a recipe have a fixed order.
            <li key={index} className={styles.ingredient}>
              {ingredient}
            </li>
          ))}
        </ul>
        <p className={styles.toCook}>
          <ButtonLink to={`${home}/cook`} quiet>
            Cook this recipe
          </ButtonLink>
        </p>
      </aside>

      <section className={styles.method} aria-labelledby="recipe-steps">
        <h2 className={ui.sectionTitle} id="recipe-steps">
          Steps
        </h2>
        <ol className={styles.steps}>
          {recipe.steps.map((step, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the steps of a recipe have a fixed order.
            <li key={index} className={styles.step}>
              <span className={styles.stepFigure} aria-hidden="true">
                {index + 1}
              </span>
              <p className={styles.stepText}>{step}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className={styles.photos} aria-labelledby="recipe-photos">
        <h2 className={ui.sectionTitle} id="recipe-photos">
          Photos
        </h2>
        {recipe.photos.length === 0 ? (
          <p className={styles.sectionNote}>
            This recipe has no photos yet. A photo of the recipe on paper keeps the handwriting.
          </p>
        ) : (
          <PhotoGrid photos={recipe.photos} toPhoto={(photoId) => `${home}/photo/${photoId}`} />
        )}
        <div className={styles.photosAdd}>{add.button(true)}</div>
        {add.message}
      </section>

      {recordings !== undefined && (
        <div className={styles.recordings}>
          <Recordings about="recipe" recordings={recipe.recordings} actions={recordings} />
        </div>
      )}

      {(recipe.stories.length > 0 || stories.length > 0) && (
        <Linked
          title="Stories with this recipe"
          none="No story has this recipe yet. Add the story of a day when the family made it."
          word="story"
          items={recipe.stories.map((story) => ({
            id: story.id,
            to: `/stories/${story.id}`,
            name: story.title,
            ...(story.date === null ? {} : { fact: String(storyYear(story)) }),
          }))}
          choices={byTime(stories)
            .filter((story) => !linked.has(story.id))
            .map((story) => ({
              id: story.id,
              label: [story.title, storyYear(story) ?? ""].filter((part) => part !== "").join(", "),
            }))}
          onAdd={onAddToStory}
          onRemove={onRemoveFromStory}
        />
      )}

      {comments !== undefined && (
        <div className={styles.comments}>
          <Comments key={recipe.id} about="recipe" actions={comments} />
        </div>
      )}

      <footer className={styles.foot}>
        <p className={ui.note}>
          {recipe.createdByName ?? "A member"} added this recipe on {dayWords(recipe.createdAt)}.
          {recipe.isChanged &&
            ` ${recipe.updatedByName ?? "A member"} changed it on ${dayWords(recipe.updatedAt)}.`}
        </p>
        <p className={ui.actions}>
          <ButtonLink to={`${home}/edit`} plain>
            Change the recipe
          </ButtonLink>
          <ButtonLink to="/recipes" plain>
            Go to the recipes
          </ButtonLink>
        </p>
      </footer>
    </article>
  );
}
