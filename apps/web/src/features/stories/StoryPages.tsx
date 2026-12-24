import type { StoryFields, TreeData } from "@app/shared";
import type { ReactNode } from "react";
import { useGo } from "../../lib/route.tsx";
import { ButtonLink, PageTitle, uiStyles as ui } from "../../ui/ui.tsx";
import { PhotoPage } from "../albums/PhotoPage.tsx";
import type { CommentActions, CommentHome } from "../comments/Comments.tsx";
import { StoriesPage } from "./StoriesPage.tsx";
import { StoryForm } from "./StoryForm.tsx";
import { StoryPage } from "./StoryPage.tsx";
import { byTime, type StorySummary, type StoryView } from "./words.ts";

const NEW = /^\/stories\/new(?:\/with\/([^/]+)(?:\/(\d{4}))?)?$/;
const STORY = /^\/stories\/([^/]+)(?:\/(edit|photo\/([^/]+)))?$/;

/** True for the address of a page of the stories. */
export const isStoryPath = (path: string) =>
  path === "/stories" || NEW.test(path) || STORY.test(path);

/** The id of the story whose page is open. Null for the list, for a new story and for other pages. */
export function openStoryId(path: string) {
  const id = NEW.test(path) ? undefined : STORY.exec(path)?.[1];
  return id ?? null;
}

/** What the pages of the stories ask the site to do. */
export type StoryActions = {
  /** Gives the id of the new story. */
  create(fields: StoryFields): Promise<string>;
  update(storyId: string, fields: StoryFields): Promise<void>;
  putBack(storyId: string, versionId: string): Promise<void>;
  remove(storyId: string): Promise<void>;
  restore(storyId: string): Promise<void>;
  /** Sends one photo. `refresh` then gets the story again. */
  addPhoto(storyId: string, photo: File): Promise<void>;
  refresh(): Promise<void>;
  setCaption(photoId: string, caption: string): Promise<void>;
  setPeople(photoId: string, people: string[]): Promise<void>;
  removePhoto(photoId: string): Promise<void>;
  restorePhoto(photoId: string): Promise<void>;
  /** Sends one recording of a story. */
  addRecording(storyId: string, sound: Blob, name: string): Promise<void>;
  removeRecording(recordingId: string): Promise<void>;
  restoreRecording(recordingId: string): Promise<void>;
  /** The comments of a story or of a photo of a story. */
  comments(on: CommentHome): CommentActions;
  /** Makes a recipe part of the story, and stops that. */
  addRecipe(storyId: string, recipeId: string): Promise<void>;
  removeRecipe(storyId: string, recipeId: string): Promise<void>;
};

function Wait({ title, text, back }: { title: string; text: string; back?: boolean }) {
  return (
    <div className={ui.narrow}>
      <PageTitle>{title}</PageTitle>
      <p className={ui.pageText}>{text}</p>
      {back === true && (
        <p className={ui.pageText}>
          <ButtonLink to="/stories" plain>
            Go to the stories
          </ButtonLink>
        </p>
      )}
    </div>
  );
}

type Loaded<T> = T | "loading" | "problem";

/**
 * Finds the page of the stories for an address: the list, one story, or the form.
 * `story` is the story of the address. It is "none" when the site has no such story.
 */
export function useStoryPage({
  path,
  stories,
  story,
  recipes,
  tree,
  viewerPersonId,
  now,
  actions,
}: {
  path: string;
  /** The recipes of the family. An empty list while the site gets them. */
  recipes: readonly { id: string; title: string }[];
  stories: Loaded<readonly StorySummary[]>;
  story: Loaded<StoryView | "none">;
  tree: Loaded<TreeData>;
  viewerPersonId: string | null;
  now: Date;
  actions: StoryActions;
}): { title: string; page: ReactNode } | null {
  const go = useGo();
  if (!isStoryPath(path)) {
    return null;
  }
  const waiting = (state: "loading" | "problem") => ({
    title: "Stories",
    page: (
      <Wait
        title="Stories"
        text={
          state === "loading" ? "One moment." : "We could not get the stories. Load the page again."
        }
      />
    ),
  });
  // Each page of the stories shows people of the tree.
  if (typeof tree === "string") {
    return waiting(tree);
  }

  if (path === "/stories") {
    return typeof stories === "string"
      ? waiting(stories)
      : { title: "Stories", page: <StoriesPage stories={stories} people={tree.people} /> };
  }
  const isNew = NEW.exec(path);
  if (isNew !== null) {
    const withPersonId = tree.people.find((one) => one.id === isNew[1])?.id;
    return {
      title: "Write a story",
      page: (
        <StoryForm
          key={path}
          story={null}
          withPersonId={withPersonId}
          withYear={isNew[2]}
          tree={tree}
          viewerPersonId={viewerPersonId}
          now={now}
          backTo={withPersonId === undefined ? "/stories" : `/person/${withPersonId}`}
          onSave={async (fields) => go(`/stories/${await actions.create(fields)}`)}
        />
      ),
    };
  }
  if (story === "loading" || story === "problem") {
    return waiting(story);
  }
  if (story === "none") {
    return {
      title: "This story does not exist",
      page: <Wait title="This story does not exist" text="A member possibly removed it." back />,
    };
  }
  const home = `/stories/${story.id}`;
  if (path.endsWith("/edit")) {
    return {
      title: "Change the story",
      page: (
        <StoryForm
          key={path}
          story={story}
          tree={tree}
          viewerPersonId={viewerPersonId}
          now={now}
          backTo={home}
          onSave={async (fields) => {
            await actions.update(story.id, fields);
            go(home);
          }}
          onPutBack={async (versionId) => {
            await actions.putBack(story.id, versionId);
            go(home);
          }}
          onRemove={() => actions.remove(story.id)}
          onRestore={async () => {
            await actions.restore(story.id);
            go(home);
          }}
        />
      ),
    };
  }
  const photoId = STORY.exec(path)?.[3];
  if (photoId !== undefined) {
    return {
      title: story.title,
      page: (
        <PhotoPage
          key={photoId}
          album={{ id: story.id, name: story.title, photos: story.photos, coverPhotoId: null }}
          home="story"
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
  const order = typeof stories === "string" ? [] : byTime(stories);
  const at = order.findIndex((one) => one.id === story.id);
  return {
    title: story.title,
    page: (
      <StoryPage
        key={story.id}
        story={story}
        tree={tree}
        viewerPersonId={viewerPersonId}
        now={now}
        before={at > 0 ? (order[at - 1] ?? null) : null}
        after={at === -1 ? null : (order[at + 1] ?? null)}
        onAddPhoto={(photo) => actions.addPhoto(story.id, photo)}
        onAdded={actions.refresh}
        recordings={{
          add: (sound, name) => actions.addRecording(story.id, sound, name),
          remove: actions.removeRecording,
          restore: actions.restoreRecording,
        }}
        comments={actions.comments({ storyId: story.id })}
        recipes={{
          all: recipes,
          add: (recipeId) => actions.addRecipe(story.id, recipeId),
          remove: (recipeId) => actions.removeRecipe(story.id, recipeId),
        }}
      />
    ),
  };
}
