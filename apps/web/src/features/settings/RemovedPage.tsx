import { useState } from "react";
import { Button, ButtonLink, PageTitle, Section, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import { dateWords } from "../people/words.ts";
import { dayWords } from "../stories/words.ts";
import styles from "./Removed.module.css";

export type RemovedKind = "album" | "photo" | "story" | "recipe" | "recording" | "event";

/** One thing that a member removed. */
export type RemovedItem = {
  kind: RemovedKind;
  id: string;
  name: string;
  /** A second fact, for example the number of photos of an album. */
  fact?: string;
  removedAt: string | Date;
  /** For a photo: the address of its small picture. */
  pictureUrl?: string;
};

/** What the server says about the removed things. */
export type RemovedData = {
  albums: readonly {
    id: string;
    name: string;
    date: string | null;
    removedAt: string | Date | null;
    photos: number;
  }[];
  photos: readonly {
    id: string;
    caption: string | null;
    removedAt: string | Date | null;
    from: string;
    /** Where the photo was. */
    home: "album" | "story" | "recipe";
    smallUrl: string;
  }[];
  stories: readonly {
    id: string;
    title: string;
    date: string | null;
    removedAt: string | Date | null;
  }[];
  recipes: readonly { id: string; title: string; removedAt: string | Date | null }[];
  events: readonly { id: string; title: string; date: string; removedAt: string | Date | null }[];
  recordings: readonly {
    id: string;
    name: string;
    removedAt: string | Date | null;
    from: string;
    /** Where the recording was. */
    home: "story" | "recipe";
  }[];
};

/** The removed things as the lines of the page. */
export function removedItems(data: RemovedData): RemovedItem[] {
  const at = (removedAt: string | Date | null) => removedAt ?? new Date(0);
  return [
    ...data.albums.map((album) => ({
      kind: "album" as const,
      id: album.id,
      name: album.name,
      fact:
        album.photos === 0
          ? "No photos"
          : album.photos === 1
            ? "1 photo"
            : `${album.photos} photos`,
      removedAt: at(album.removedAt),
    })),
    ...data.photos.map((photo) => ({
      kind: "photo" as const,
      id: photo.id,
      name: photo.caption ?? "A photo with no caption",
      fact: `From the ${photo.home} “${photo.from}”`,
      removedAt: at(photo.removedAt),
      pictureUrl: photo.smallUrl,
    })),
    ...data.stories.map((story) => ({
      kind: "story" as const,
      id: story.id,
      name: story.title,
      ...(story.date === null ? {} : { fact: `A story of ${dateWords(story.date)}` }),
      removedAt: at(story.removedAt),
    })),
    ...data.recipes.map((recipe) => ({
      kind: "recipe" as const,
      id: recipe.id,
      name: recipe.title,
      removedAt: at(recipe.removedAt),
    })),
    ...data.recordings.map((recording) => ({
      kind: "recording" as const,
      id: recording.id,
      name: recording.name,
      fact: `From the ${recording.home} “${recording.from}”`,
      removedAt: at(recording.removedAt),
    })),
    ...data.events.map((event) => ({
      kind: "event" as const,
      id: event.id,
      name: event.title,
      fact: `An event on ${dateWords(event.date)}`,
      removedAt: at(event.removedAt),
    })),
  ];
}

const TITLES: Record<RemovedKind, string> = {
  album: "Albums",
  photo: "Photos",
  story: "Stories",
  recipe: "Recipes",
  recording: "Recordings",
  event: "Events",
};

const THE: Record<RemovedKind, string> = {
  album: "the album",
  photo: "the photo",
  story: "the story",
  recipe: "the recipe",
  recording: "the recording",
  event: "the event",
};

function Row({
  item,
  onPutBack,
  onDelete,
}: {
  item: RemovedItem;
  onPutBack(item: RemovedItem): Promise<void>;
  onDelete(item: RemovedItem): Promise<void>;
}) {
  const action = useAction();
  const [isSure, setIsSure] = useState(false);
  return (
    <li className={styles.row}>
      {item.pictureUrl !== undefined && (
        <img className={styles.picture} src={item.pictureUrl} alt="" loading="lazy" />
      )}
      <span className={ui.rowText}>
        <b>{item.name}</b>
        {item.fact !== undefined && <span>{item.fact}</span>}
        <span>Removed on {dayWords(item.removedAt)}.</span>
        {isSure && <span>Nobody can put {THE[item.kind]} back after this.</span>}
        {action.message}
      </span>
      <span className={styles.actions}>
        {isSure ? (
          <>
            <Button
              busy={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await onDelete(item);
                  return undefined;
                })
              }
            >
              Yes, delete for ever
            </Button>
            <Button plain onClick={() => setIsSure(false)}>
              Keep {THE[item.kind]}
            </Button>
          </>
        ) : (
          <>
            <Button
              plain
              busy={action.busy}
              aria-label={`Put back: ${item.name}`}
              onClick={() =>
                void action.run(async () => {
                  await onPutBack(item);
                  return undefined;
                })
              }
            >
              Put back
            </Button>
            <Button
              plain
              aria-label={`Delete for ever: ${item.name}`}
              onClick={() => setIsSure(true)}
            >
              Delete for ever
            </Button>
          </>
        )}
      </span>
    </li>
  );
}

/**
 * The things that the members removed. An admin puts a thing back or deletes it for ever.
 * Only an admin gets this page.
 */
export function RemovedPage({
  items,
  onPutBack,
  onDelete,
}: {
  /** Null while the server has not answered. */
  items: readonly RemovedItem[] | null;
  onPutBack(item: RemovedItem): Promise<void>;
  onDelete(item: RemovedItem): Promise<void>;
}) {
  const kinds = (Object.keys(TITLES) as RemovedKind[]).filter((kind) =>
    items?.some((item) => item.kind === kind),
  );
  return (
    <div className={styles.page}>
      <PageTitle>Removed things</PageTitle>
      {items !== null && (
        <p className={ui.lead}>
          {items.length === 0
            ? "Nothing is here. When a member removes an album, a photo, a story or an event, the site keeps it here."
            : "The members removed these things. The site keeps each one until you delete it for ever."}
        </p>
      )}
      {kinds.map((kind) => (
        <Section key={kind} title={TITLES[kind]}>
          <ul className={ui.rows}>
            {items
              ?.filter((item) => item.kind === kind)
              .map((item) => (
                <Row key={item.id} item={item} onPutBack={onPutBack} onDelete={onDelete} />
              ))}
          </ul>
        </Section>
      ))}
      <p className={ui.pageText}>
        <ButtonLink to="/settings" plain>
          Site settings
        </ButtonLink>
      </p>
    </div>
  );
}
