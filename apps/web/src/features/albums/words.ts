import { dateWords } from "../people/words.ts";

/** One photo, as a page shows it. A guest does not get who added it. */
export type PhotoView = {
  id: string;
  smallUrl: string;
  fullUrl: string;
  /** The size of the large picture in pixels. */
  width: number;
  height: number;
  caption: string | null;
  addedByName?: string | null;
  createdAt?: string | Date;
  /** The ids of the people of the tree who are in the photo. A guest does not get them. */
  people?: string[];
};

/** A photo that a person is in, with the address of its page and the name of its album or story. */
export type PersonPhotoView = PhotoView & { to: string; from: string | null };

/** An album in the list of albums, with its first photos. */
export type AlbumSummary = {
  id: string;
  name: string;
  date: string | null;
  photoCount: number;
  isShared: boolean;
  createdByName: string | null;
  photos: PhotoView[];
};

/** One album with all its photos. */
export type AlbumView = {
  id: string;
  name: string;
  date: string | null;
  createdByName: string | null;
  coverPhotoId: string | null;
  /** The link and the password for guests. Null when the album is not shared. */
  share: { link: string; password: string } | null;
  photos: PhotoView[];
};

export type AlbumFields = { name: string; date: string | null };

export const countWords = (count: number) =>
  count === 0 ? "No photos yet" : count === 1 ? "1 photo" : `${count} photos`;

/** One line about an album: when the photos are from, and the number of photos. */
export const albumLine = (
  album: { date: string | null; photoCount: number },
  more: string[] = [],
) =>
  [album.date === null ? "" : dateWords(album.date), countWords(album.photoCount), ...more]
    .filter((part) => part !== "")
    .map((part) => `${part}.`)
    .join(" ");

/** The words for a photo that a person cannot see. */
export const altOf = (photo: PhotoView, index: number) => photo.caption ?? `Photo ${index + 1}`;
