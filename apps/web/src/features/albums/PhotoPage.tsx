import { buildKinGraph, displayName, type TreeData } from "@app/shared";
import { type FormEvent, useMemo, useRef, useState } from "react";
import { Button, ButtonLink, Field, SelectField, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import { type CommentActions, Comments } from "../comments/Comments.tsx";
import { PersonRow } from "../people/PersonRow.tsx";
import { dayOf, kinWords, lifeYears } from "../people/words.ts";
import styles from "./Albums.module.css";
import { OnePhoto, type PhotoHome } from "./Photos.tsx";
import type { AlbumView } from "./words.ts";

const dayWords = (date: string | Date) =>
  new Date(date)
    .toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    .replaceAll(" ", "\u00a0");

/**
 * One photo for a member, with the caption and what the member can do with the photo.
 * The photo is in an album, with a story or with a recipe. Only an album has a cover.
 */
export function PhotoPage({
  album,
  home: kind = "album",
  photoId,
  who,
  comments,
  onCaption,
  onCover,
  onRemove,
  onRestore,
}: {
  album: Pick<AlbumView, "id" | "name" | "photos" | "coverPhotoId">;
  /** For a photo of a story or of a recipe: `album` then has its id, its title and its photos. */
  home?: PhotoHome;
  photoId: string;
  /** The comments of a photo. The page has no comments without it. */
  comments?: (photoId: string) => CommentActions;
  /** The tree, so the member can say who is in the photo. The page has no such section without it. */
  who?: {
    tree: TreeData;
    viewerPersonId: string | null;
    now: Date;
    /** Saves the full list of the people in the photo. */
    onPeople(people: string[]): Promise<void>;
  };
  onCaption(caption: string): Promise<void>;
  onCover?(): Promise<void>;
  onRemove(): Promise<void>;
  onRestore(): Promise<void>;
}) {
  const home = `${{ album: "/photos", story: "/stories", recipe: "/recipes" }[kind]}/${album.id}`;
  const photo = album.photos.find((one) => one.id === photoId);
  const [caption, setCaption] = useState(photo?.caption ?? "");
  // True after the member removed this photo on this page: the page then offers to put it back.
  const [isRemoved, setIsRemoved] = useState(false);
  const save = useAction();
  const more = useAction();
  const wasCover = useRef(false);
  const isCover =
    album.coverPhotoId === photoId ||
    (album.coverPhotoId === null && album.photos[0]?.id === photoId);

  if (isRemoved && photo === undefined) {
    return (
      <div className={ui.narrow}>
        <h1 className={ui.title}>The photo is removed</h1>
        <p className={ui.pageText}>
          {kind === "album"
            ? `It is not in the album “${album.name}” now.`
            : `It is not with the ${kind} “${album.name}” now.`}
        </p>
        {more.message}
        <div className={`${ui.actions} ${styles.albumActions}`}>
          <Button
            quiet
            busy={more.busy}
            onClick={() =>
              void more.run(async () => {
                await onRestore();
                setIsRemoved(false);
                return undefined;
              })
            }
          >
            Put the photo back
          </Button>
          <ButtonLink to={home} plain>
            Go to the {kind}
          </ButtonLink>
        </div>
      </div>
    );
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save.run(async () => {
      await onCaption(caption);
      return caption.trim() === "" ? "The photo has no caption now." : "The caption is saved.";
    });
  }

  return (
    <OnePhoto
      photos={album.photos}
      photoId={photoId}
      albumName={album.name}
      toAlbum={home}
      toPhoto={(id) => `${home}/photo/${id}`}
      home={kind}
    >
      {photo !== undefined && (
        <div className={styles.about}>
          <form className={ui.stack} onSubmit={submit} noValidate>
            <Field
              label="Caption"
              hint="For example who is in the photo, and where."
              value={caption}
              onChange={(event) => setCaption(event.target.value)}
              maxLength={500}
              autoComplete="off"
              aria-describedby={save.problemId}
            />
            {save.message}
            <Button type="submit" quiet busy={save.busy}>
              Save the caption
            </Button>
          </form>

          {who !== undefined && <InPhoto key={photo.id} people={photo.people ?? []} who={who} />}

          {comments !== undefined && (
            <Comments key={`comments-${photo.id}`} about="photo" actions={comments(photo.id)} />
          )}

          <div className={ui.stack}>
            {photo.createdAt !== undefined && (
              <p className={ui.note}>
                {photo.addedByName ?? "A member"} added this photo on {dayWords(photo.createdAt)}.
              </p>
            )}
            {more.message}
            <div className={ui.actions}>
              {onCover === undefined ? null : isCover || wasCover.current ? (
                <p className={ui.note}>This photo shows the album in the list of albums.</p>
              ) : (
                <Button
                  plain
                  onClick={() =>
                    void more.run(async () => {
                      await onCover();
                      wasCover.current = true;
                      return "This photo now shows the album in the list of albums.";
                    })
                  }
                >
                  Use as the cover
                </Button>
              )}
              <Button
                plain
                onClick={() =>
                  void more.run(async () => {
                    await onRemove();
                    setIsRemoved(true);
                    return undefined;
                  })
                }
              >
                Remove the photo
              </Button>
            </div>
          </div>
        </div>
      )}
    </OnePhoto>
  );
}

/**
 * The people of the tree who are in a photo. The member chooses a person from the tree.
 * Each person is a link to the page of the person, and that page shows the photo.
 */
function InPhoto({
  people,
  who,
}: {
  people: readonly string[];
  who: NonNullable<Parameters<typeof PhotoPage>[0]["who"]>;
}) {
  const { tree, viewerPersonId, now, onPeople } = who;
  const [addId, setAddId] = useState("");
  const change = useAction();
  const today = dayOf(now);
  const graph = useMemo(() => buildKinGraph(tree), [tree]);
  const byId = useMemo(() => new Map(tree.people.map((one) => [one.id, one])), [tree]);
  // A person whom a member removed from the tree is not in the list.
  const inPhoto = people.flatMap((id) => byId.get(id) ?? []);
  const others = useMemo(
    () =>
      tree.people
        .filter((one) => !people.includes(one.id))
        .sort((a, b) => displayName(a).localeCompare(displayName(b))),
    [tree, people],
  );

  return (
    <section className={ui.stack} aria-labelledby="in-photo">
      <h2 className={ui.sectionTitle} id="in-photo">
        In this photo
      </h2>
      {inPhoto.length === 0 ? (
        <p className={ui.note}>
          Nobody yet. Choose each person of the tree who is in the photo. The page of the person
          then shows this photo.
        </p>
      ) : (
        <ul className={styles.inPhoto}>
          {inPhoto.map((person) => (
            <li key={person.id}>
              <div className={styles.inPhotoWho}>
                <PersonRow
                  person={person}
                  today={today}
                  text={[lifeYears(person), kinWords(graph, viewerPersonId, person) ?? ""]
                    .filter((part) => part !== "")
                    .join(". ")}
                />
              </div>
              <Button
                plain
                aria-label={`Remove ${displayName(person)} from the photo`}
                onClick={() =>
                  void change.run(async () => {
                    await onPeople(people.filter((id) => id !== person.id));
                    return `${displayName(person)} is not in the list now.`;
                  })
                }
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <SelectField
          label="Add a person"
          value={addId}
          onChange={(event) => setAddId(event.target.value)}
          aria-describedby={change.problemId}
        >
          <option value="">Choose a person</option>
          {others.map((person) => (
            <option key={person.id} value={person.id}>
              {[displayName(person), lifeYears(person)].filter(Boolean).join(", ")}
            </option>
          ))}
        </SelectField>
      )}
      {change.message}
      {addId !== "" && (
        <Button
          quiet
          busy={change.busy}
          onClick={() =>
            void change.run(async () => {
              const person = byId.get(addId);
              await onPeople([...people, addId]);
              setAddId("");
              return person === undefined ? undefined : `${displayName(person)} is in the photo.`;
            })
          }
        >
          Add the person
        </Button>
      )}
    </section>
  );
}
