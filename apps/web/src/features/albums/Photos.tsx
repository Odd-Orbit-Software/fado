import { type CSSProperties, type ReactNode, useEffect, useId, useState } from "react";
import { PageLink, useGo } from "../../lib/route.tsx";
import { ButtonLink, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./Albums.module.css";
import { altOf, type PhotoView } from "./words.ts";

/** The types of picture that the site reads as a photo. */
export const PHOTO_TYPES =
  "image/png,image/jpeg,image/webp,image/gif,image/tiff,image/avif,image/heic,image/heif,.heic,.heif";

/**
 * The control that adds photos to an album, to a story or to a recipe. The member can choose many photos
 * at one time. The site saves them one after the other and says which files it refused.
 * The parent shows `message` where the page has room for it.
 */
export function useAddPhotos({
  onAddPhoto,
  onAdded,
}: {
  /** Sends one photo to the site. */
  onAddPhoto(photo: File): Promise<void>;
  /** Gets the photos again after the last photo. */
  onAdded(): Promise<void>;
}) {
  const id = useId();
  const add = useAction();
  const [progress, setProgress] = useState<string | null>(null);

  function addPhotos(files: File[]) {
    void add.run(async () => {
      const refused: string[] = [];
      let problem = "";
      for (const [index, file] of files.entries()) {
        setProgress(
          files.length === 1
            ? "Saving the photo…"
            : `Saving photo ${index + 1} of ${files.length}…`,
        );
        try {
          await onAddPhoto(file);
        } catch (error) {
          refused.push(file.name);
          problem = error instanceof Error ? error.message : "";
        }
      }
      setProgress(null);
      const saved = files.length - refused.length;
      if (saved > 0) {
        await onAdded();
      }
      if (saved === 0) {
        throw new Error(
          files.length === 1 ? problem : `The site could not save these photos. ${problem}`,
        );
      }
      const done = saved === 1 ? "1 photo is saved." : `${saved} photos are saved.`;
      return refused.length === 0
        ? done
        : `${done} The site could not save ${refused.length === 1 ? "1 file" : `${refused.length} files`}: ${refused.join(", ")}.`;
    });
  }

  return {
    message: add.message,
    /** The button. `quiet` makes it the second button of a page. */
    button: (quiet = false) => (
      <div>
        <input
          className={ui.file}
          id={id}
          type="file"
          multiple
          accept={PHOTO_TYPES}
          aria-describedby={add.problemId}
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            event.target.value = "";
            if (files.length > 0) {
              addPhotos(files);
            }
          }}
        />
        <label
          className={quiet ? `${ui.button} ${ui.quiet}` : ui.button}
          htmlFor={id}
          aria-disabled={add.busy}
        >
          {progress ?? "Add photos"}
        </label>
      </div>
    ),
  };
}

/** The photos of an album, of a story or of a recipe in rows. Each photo keeps its proportions, as a print. */
export function PhotoGrid<T extends PhotoView>({
  photos,
  toPhoto,
}: {
  photos: readonly T[];
  /** The address of the page of one photo. */
  toPhoto(photoId: string, photo: T): string;
}) {
  return (
    <ul className={styles.grid}>
      {photos.map((photo, index) => (
        <li
          key={photo.id}
          style={{ "--ar": (photo.width / photo.height).toFixed(3) } as CSSProperties}
        >
          <PageLink to={toPhoto(photo.id, photo)} mark={false}>
            <img
              src={photo.smallUrl}
              alt={altOf(photo, index)}
              width={photo.width}
              height={photo.height}
              loading="lazy"
            />
          </PageLink>
        </li>
      ))}
    </ul>
  );
}

/** Where a photo is: in an album, with a story or with a recipe. The word is also the word of the page. */
export type PhotoHome = "album" | "story" | "recipe";

/**
 * One photo of an album, of a story or of a recipe, as large as the screen lets it be, with its caption
 * and the links to the photo before and the photo after.
 */
export function OnePhoto({
  photos,
  photoId,
  albumName,
  toAlbum,
  toPhoto,
  home = "album",
  children,
}: {
  photos: readonly PhotoView[];
  photoId: string;
  /** The name of the album, of the story or of the recipe, and the address of its page. */
  albumName: string;
  toAlbum: string;
  /** Where the photo is. */
  home?: PhotoHome;
  toPhoto(photoId: string): string;
  /** What a member can do with the photo. A guest has nothing here. */
  children?: ReactNode;
}) {
  const go = useGo();
  const index = photos.findIndex((one) => one.id === photoId);
  const photo = photos[index];
  const before = photos[index - 1];
  const after = photos[index + 1];
  const beforeTo = before === undefined ? null : toPhoto(before.id);
  const afterTo = after === undefined ? null : toPhoto(after.id);

  // The arrow keys go to the photo before and the photo after, except while the person types.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select") !== null || event.altKey || event.metaKey) {
        return;
      }
      if (event.key === "ArrowLeft" && beforeTo !== null) {
        go(beforeTo);
      } else if (event.key === "ArrowRight" && afterTo !== null) {
        go(afterTo);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [beforeTo, afterTo, go]);

  if (photo === undefined) {
    return (
      <div className={ui.narrow}>
        <h1 className={ui.title}>
          {home === "album"
            ? "This photo is not in the album"
            : `This photo is not with the ${home}`}
        </h1>
        <p className={ui.pageText}>A member possibly removed it.</p>
        <p className={ui.pageText}>
          <ButtonLink to={toAlbum} plain>
            Go to the {home}
          </ButtonLink>
        </p>
      </div>
    );
  }

  return (
    <div>
      <div
        className={styles.frame}
        style={
          {
            "--ar": (photo.width / photo.height).toFixed(3),
            maxWidth: `max(20rem, ${photo.width}px)`,
          } as CSSProperties
        }
      >
        <p className={styles.above}>
          <PageLink to={toAlbum} mark={false}>
            {albumName}
          </PageLink>
          <span>
            Photo {index + 1} of {photos.length}
          </span>
        </p>
        <figure className={styles.figure}>
          <img
            key={photo.id}
            src={photo.fullUrl}
            alt={altOf(photo, index)}
            width={photo.width}
            height={photo.height}
          />
          {photo.caption !== null && <figcaption>{photo.caption}</figcaption>}
        </figure>
        <nav className={styles.turn} aria-label={`Photos of the ${home}`}>
          {beforeTo !== null ? (
            <ButtonLink to={beforeTo} plain>
              The photo before
            </ButtonLink>
          ) : (
            <span />
          )}
          {afterTo !== null && (
            <ButtonLink to={afterTo} plain>
              The next photo
            </ButtonLink>
          )}
        </nav>
      </div>
      {children}
    </div>
  );
}
