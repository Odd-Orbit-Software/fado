import { type CSSProperties, type ReactNode, useEffect } from "react";
import { PageLink, useGo } from "../../lib/route.tsx";
import { ButtonLink, uiStyles as ui } from "../../ui/ui.tsx";
import styles from "./Albums.module.css";
import { altOf, type PhotoView } from "./words.ts";

/** The photos of an album in rows. Each photo keeps its proportions, as a print. */
export function PhotoGrid({
  photos,
  toPhoto,
}: {
  photos: readonly PhotoView[];
  /** The address of the page of one photo. */
  toPhoto(photoId: string): string;
}) {
  return (
    <ul className={styles.grid}>
      {photos.map((photo, index) => (
        <li
          key={photo.id}
          style={{ "--ar": (photo.width / photo.height).toFixed(3) } as CSSProperties}
        >
          <PageLink to={toPhoto(photo.id)} mark={false}>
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

/**
 * One photo of an album, as large as the screen lets it be, with its caption
 * and the links to the photo before and the photo after.
 */
export function OnePhoto({
  photos,
  photoId,
  albumName,
  toAlbum,
  toPhoto,
  children,
}: {
  photos: readonly PhotoView[];
  photoId: string;
  albumName: string;
  toAlbum: string;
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
        <h1 className={ui.title}>This photo is not in the album</h1>
        <p className={ui.pageText}>A member possibly removed it.</p>
        <p className={ui.pageText}>
          <ButtonLink to={toAlbum} plain>
            Go to the album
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
        <nav className={styles.turn} aria-label="Photos of the album">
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
