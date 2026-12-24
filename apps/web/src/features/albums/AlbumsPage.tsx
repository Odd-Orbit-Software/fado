import { PageLink } from "../../lib/route.tsx";
import { ButtonLink, PageTitle, uiStyles as ui } from "../../ui/ui.tsx";
import styles from "./Albums.module.css";
import { type AlbumSummary, albumLine, altOf } from "./words.ts";

/** The first photos of an album in one row. The first is the widest. */
export function Strip({ photos }: { photos: AlbumSummary["photos"] }) {
  return (
    <span className={styles.strip}>
      {[0, 1, 2].map((index) => {
        const photo = photos[index];
        return photo === undefined ? (
          // An album with one or two photos keeps the three places.
          <span key={index} className={styles.gap} />
        ) : (
          <img key={photo.id} src={photo.smallUrl} alt={altOf(photo, index)} loading="lazy" />
        );
      })}
    </span>
  );
}

/** The albums of the family, the album with the newest photo first. */
export function AlbumsPage({ albums }: { albums: readonly AlbumSummary[] }) {
  return (
    <div className={styles.page}>
      <div className={ui.narrow}>
        <PageTitle>Photos</PageTitle>
        <p className={ui.pageText}>
          {albums.length === 0
            ? "The family has no albums yet. Make the first album, then add photos from your phone or your computer."
            : `${albums.length === 1 ? "1 album" : `${albums.length} albums`}. Each member can make an album and can add photos to each album.`}
        </p>
        <p className={styles.make}>
          <ButtonLink to="/photos/new">Make an album</ButtonLink>
        </p>
      </div>

      <ul className={styles.albums}>
        {albums.map((album) => (
          <li key={album.id}>
            <PageLink to={`/photos/${album.id}`} className={styles.album} mark={false}>
              {album.photos.length > 0 && <Strip photos={album.photos} />}
              <b>{album.name}</b>
              <span className={styles.albumLine}>
                {albumLine(album, album.isShared ? ["Shared with guests"] : [])}
              </span>
            </PageLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
