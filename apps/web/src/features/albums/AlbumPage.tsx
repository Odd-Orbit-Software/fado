import { ButtonLink, uiStyles as ui } from "../../ui/ui.tsx";
import styles from "./Albums.module.css";
import { PhotoGrid, useAddPhotos } from "./Photos.tsx";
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
  const add = useAddPhotos({ onAddPhoto, onAdded });
  const home = `/photos/${album.id}`;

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
        {add.button()}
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
