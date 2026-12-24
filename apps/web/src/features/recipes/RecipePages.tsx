import type { RecipeFields, TreeData } from "@app/shared";
import type { ReactNode } from "react";
import { useGo } from "../../lib/route.tsx";
import { ButtonLink, PageTitle, uiStyles as ui } from "../../ui/ui.tsx";
import { PhotoPage } from "../albums/PhotoPage.tsx";
import type { CommentActions, CommentHome } from "../comments/Comments.tsx";
import { dayOf } from "../people/words.ts";
import type { StorySummary } from "../stories/words.ts";
import { AskRecipePage, type RecipeQuestion } from "./AskRecipePage.tsx";
import { CookPage } from "./CookPage.tsx";
import { RecipeForm } from "./RecipeForm.tsx";
import { RecipePage } from "./RecipePage.tsx";
import { RecipesPage } from "./RecipesPage.tsx";
import type { RecipeSummary, RecipeView } from "./words.ts";

const NEW = /^\/recipes\/new(?:\/of\/([^/]+))?$/;
const ASK = /^\/recipes\/ask(?:\/([^/]+))?$/;
const RECIPE = /^\/recipes\/([^/]+)(?:\/(edit|cook|photo\/([^/]+)))?$/;

/** True for the address of a page of the recipes. */
export const isRecipePath = (path: string) =>
  path === "/recipes" || NEW.test(path) || ASK.test(path) || RECIPE.test(path);

/** True for the address of the page that asks a member for a recipe. */
export const isRecipeAskPath = (path: string) => ASK.test(path);

/** The id of the recipe whose page is open. Null for the list, for the forms and for other pages. */
export function openRecipeId(path: string) {
  const id = NEW.test(path) || ASK.test(path) ? undefined : RECIPE.exec(path)?.[1];
  return id ?? null;
}

/** What the pages of the recipes ask the site to do. */
export type RecipeActions = {
  /** Gives the id of the new recipe. */
  create(fields: RecipeFields): Promise<string>;
  update(recipeId: string, fields: RecipeFields): Promise<void>;
  putBack(recipeId: string, versionId: string): Promise<void>;
  remove(recipeId: string): Promise<void>;
  restore(recipeId: string): Promise<void>;
  /** Sends one photo. `refresh` then gets the recipe again. */
  addPhoto(recipeId: string, photo: File): Promise<void>;
  refresh(): Promise<void>;
  setCaption(photoId: string, caption: string): Promise<void>;
  setPeople(photoId: string, people: string[]): Promise<void>;
  removePhoto(photoId: string): Promise<void>;
  restorePhoto(photoId: string): Promise<void>;
  /** Sends one recording of a recipe. */
  addRecording(recipeId: string, sound: Blob, name: string): Promise<void>;
  removeRecording(recordingId: string): Promise<void>;
  restoreRecording(recordingId: string): Promise<void>;
  /** The comments of a recipe or of a photo of a recipe. */
  comments(on: CommentHome): CommentActions;
  /** Makes the recipe part of a story, and stops that. */
  addToStory(recipeId: string, storyId: string): Promise<void>;
  removeFromStory(recipeId: string, storyId: string): Promise<void>;
  /** Sends a question to a member. Gives the name of the member who gets it. */
  ask(question: RecipeQuestion): Promise<string>;
};

function Wait({ title, text, back }: { title: string; text: string; back?: boolean }) {
  return (
    <div className={ui.narrow}>
      <PageTitle>{title}</PageTitle>
      <p className={ui.pageText}>{text}</p>
      {back === true && (
        <p className={ui.pageText}>
          <ButtonLink to="/recipes" plain>
            Go to the recipes
          </ButtonLink>
        </p>
      )}
    </div>
  );
}

type Loaded<T> = T | "loading" | "problem";

/**
 * Finds the page of the recipes for an address: the list, one recipe, the page for the kitchen or a form.
 * `recipe` is the recipe of the address. It is "none" when the site has no such recipe.
 */
export function useRecipePage({
  path,
  recipes,
  recipe,
  stories,
  tree,
  members,
  viewerPersonId,
  now,
  actions,
}: {
  path: string;
  recipes: Loaded<readonly RecipeSummary[]>;
  recipe: Loaded<RecipeView | "none">;
  /** The stories of the family. An empty list while the site gets them. */
  stories: readonly StorySummary[];
  tree: Loaded<TreeData>;
  /** The other members of the site. Null while the server has not answered. */
  members: readonly { id: string; name: string }[] | null;
  viewerPersonId: string | null;
  now: Date;
  actions: RecipeActions;
}): { title: string; page: ReactNode } | null {
  const go = useGo();
  if (!isRecipePath(path)) {
    return null;
  }
  const waiting = (state: "loading" | "problem") => ({
    title: "Recipes",
    page: (
      <Wait
        title="Recipes"
        text={
          state === "loading" ? "One moment." : "We could not get the recipes. Load the page again."
        }
      />
    ),
  });
  // Each page of the recipes shows people of the tree.
  if (typeof tree === "string") {
    return waiting(tree);
  }

  if (path === "/recipes") {
    return typeof recipes === "string"
      ? waiting(recipes)
      : {
          title: "Recipes",
          page: <RecipesPage recipes={recipes} people={tree.people} today={dayOf(now)} />,
        };
  }
  const isAsk = ASK.exec(path);
  if (isAsk !== null) {
    return {
      title: "Ask for a recipe",
      page: (
        <AskRecipePage
          key={path}
          people={tree.people}
          ofPersonId={isAsk[1]}
          members={members}
          onAsk={actions.ask}
        />
      ),
    };
  }
  const isNew = NEW.exec(path);
  if (isNew !== null) {
    const ofPersonId = tree.people.find((one) => one.id === isNew[1])?.id;
    return {
      title: "Add a recipe",
      page: (
        <RecipeForm
          key={path}
          recipe={null}
          ofPersonId={ofPersonId}
          tree={tree}
          backTo={ofPersonId === undefined ? "/recipes" : `/person/${ofPersonId}`}
          onSave={async (fields) => go(`/recipes/${await actions.create(fields)}`)}
        />
      ),
    };
  }
  if (recipe === "loading" || recipe === "problem") {
    return waiting(recipe);
  }
  if (recipe === "none") {
    return {
      title: "This recipe does not exist",
      page: <Wait title="This recipe does not exist" text="A member possibly removed it." back />,
    };
  }
  const home = `/recipes/${recipe.id}`;
  if (path.endsWith("/edit")) {
    return {
      title: "Change the recipe",
      page: (
        <RecipeForm
          key={path}
          recipe={recipe}
          tree={tree}
          backTo={home}
          onSave={async (fields) => {
            await actions.update(recipe.id, fields);
            go(home);
          }}
          onPutBack={async (versionId) => {
            await actions.putBack(recipe.id, versionId);
            go(home);
          }}
          onRemove={() => actions.remove(recipe.id)}
          onRestore={async () => {
            await actions.restore(recipe.id);
            go(home);
          }}
        />
      ),
    };
  }
  if (path.endsWith("/cook")) {
    return { title: recipe.title, page: <CookPage key={recipe.id} recipe={recipe} /> };
  }
  const photoId = RECIPE.exec(path)?.[3];
  if (photoId !== undefined) {
    return {
      title: recipe.title,
      page: (
        <PhotoPage
          key={photoId}
          album={{ id: recipe.id, name: recipe.title, photos: recipe.photos, coverPhotoId: null }}
          home="recipe"
          photoId={photoId}
          who={{
            tree,
            viewerPersonId,
            now,
            onPeople: (people) => actions.setPeople(photoId, people),
          }}
          comments={(id) => actions.comments({ photoId: id })}
          onCaption={(caption) => actions.setCaption(photoId, caption)}
          onRemove={() => actions.removePhoto(photoId)}
          onRestore={() => actions.restorePhoto(photoId)}
        />
      ),
    };
  }
  return {
    title: recipe.title,
    page: (
      <RecipePage
        key={recipe.id}
        recipe={recipe}
        tree={tree}
        stories={stories}
        viewerPersonId={viewerPersonId}
        now={now}
        onAddPhoto={(photo) => actions.addPhoto(recipe.id, photo)}
        onAdded={actions.refresh}
        recordings={{
          add: (sound, name) => actions.addRecording(recipe.id, sound, name),
          remove: actions.removeRecording,
          restore: actions.restoreRecording,
        }}
        comments={actions.comments({ recipeId: recipe.id })}
        onAddToStory={(storyId) => actions.addToStory(recipe.id, storyId)}
        onRemoveFromStory={(storyId) => actions.removeFromStory(recipe.id, storyId)}
      />
    ),
  };
}
