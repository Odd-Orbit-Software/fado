import { useId, useState } from "react";
import { ButtonLink, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./Albums.module.css";
import { PhotoGrid } from "./Photos.tsx";
import { type AlbumView, albumLine } from "./words.ts";

/** One album for a member: its photos, and the buttons to add photos, to share and to change the album. */
export function AlbumPage({
  album,
  onAddPhoto,
  onAdded,
}: {
  album: AlbumView;
  /** Sends one photo to the site. */
  onAddPhoto(photo: File): Promise<void>;
  /** Gets the album again after the last photo. */
  onAdded(): Promise<void>;
}) {
  const id = useId();
  const add = useAction();
  const [progress, setProgress] = useState<string | null>(null);
  const home = `/photos/${album.id}`;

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

  return (
    <div className={styles.page}>
      <h1 className={ui.title}>{album.name}</h1>
      <p className={ui.pageText}>
        {albumLine(
          { date: album.date, photoCount: album.photos.length },
          album.createdByName === null ? [] : [`${album.createdByName} made this album`],
        )}
      </p>

      <div className={`${ui.actions} ${styles.albumActions}`}>
        <div>
          <input
            className={ui.file}
            id={id}
            type="file"
            multiple
            accept="image/png,image/jpeg,image/webp,image/gif,image/tiff,image/avif,image/heic,image/heif,.heic,.heif"
            aria-describedby={add.problemId}
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              event.target.value = "";
              if (files.length > 0) {
                addPhotos(files);
              }
            }}
          />
          <label className={ui.button} htmlFor={id} aria-disabled={add.busy}>
            {progress ?? "Add photos"}
          </label>
        </div>
        <ButtonLink to={`${home}/share`} quiet>
          {album.share === null ? "Share with guests" : "Shared with guests"}
        </ButtonLink>
        <ButtonLink to={`${home}/edit`} plain>
          Change the album
        </ButtonLink>
      </div>
      {add.message}

      {album.photos.length === 0 ? (
        <p className={`${ui.pageText} ${styles.empty}`}>
          This album has no photos yet. You can choose many photos at one time.
        </p>
      ) : (
        <PhotoGrid photos={album.photos} toPhoto={(photoId) => `${home}/photo/${photoId}`} />
      )}
    </div>
  );
}
