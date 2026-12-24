import { NO_ANSWER } from "./problem.ts";

/**
 * Sends one file to the server as the body of a request, and gives the answer of the server.
 * `tooLarge` and `wrongType` are the sentences for a file that the server refuses.
 */
export async function sendFile<T>({
  url,
  method,
  file,
  tooLarge,
  wrongType,
}: {
  url: string;
  method: "PUT" | "POST";
  file: Blob;
  tooLarge: string;
  wrongType: string;
}): Promise<T> {
  // The server finds the type of the file from its contents, not from this header.
  const response = await fetch(url, {
    method,
    headers: { "content-type": "application/octet-stream" },
    body: file,
  }).catch(() => {
    throw new Error(NO_ANSWER);
  });
  if (response.status === 413) {
    throw new Error(tooLarge);
  }
  if (response.status === 415) {
    throw new Error(wrongType);
  }
  const answer = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || answer === null) {
    throw new Error(answer?.error ?? NO_ANSWER);
  }
  return answer;
}

/** Sends a picture of a person to the server. */
export const savePicture = (personId: string, picture: File) =>
  sendFile<{ pictureUrl: string }>({
    url: `/api/media/person/${personId}/picture`,
    method: "PUT",
    file: picture,
    tooLarge: "This picture is too large. Use a picture of 12 MB or smaller.",
    wrongType: "Use a picture. It can be JPEG, HEIC, PNG, WebP, GIF, TIFF or AVIF.",
  });

/** Sends a file of a person to the server, with the name that the member gave. */
export const saveFile = (personId: string, name: string, file: File) =>
  sendFile<{ id: string }>({
    url: `/api/media/person/${personId}/files?name=${encodeURIComponent(name)}`,
    method: "POST",
    file,
    tooLarge: "This file is too large. Use a file of 25 MB or smaller.",
    wrongType:
      "Use a PDF document or a picture. The picture can be JPEG, HEIC, PNG, WebP, GIF, TIFF or AVIF.",
  });

/** Sends one photo of an album, of a story or of a recipe to the server. */
export const savePhoto = (
  homeId: string,
  photo: File,
  home: "album" | "story" | "recipe" = "album",
) =>
  sendFile<{ id: string }>({
    url: `/api/media/${home}/${homeId}/photos`,
    method: "POST",
    file: photo,
    tooLarge: "A photo can be 30 MB at most.",
    wrongType:
      "The site cannot read this file as a photo. Use JPEG, HEIC, PNG, WebP, GIF, TIFF or AVIF.",
  });

/** What a GEDCOM file has, as the server reads it. */
export type GedcomFacts = {
  people: number;
  couples: number;
  /** The number of people with no first name in the file. */
  noName: number;
  /** True for a file in an old set of characters: letters with accents can be wrong. */
  isOldSet: boolean;
  /** The number of people who are on the tree now. Only the check gives it. */
  onTree?: number;
};

/**
 * Sends a GEDCOM file to the server. With `check`, the server says what the file has
 * and does not change the tree.
 */
export const sendGedcom = (file: File, check: boolean) =>
  sendFile<GedcomFacts>({
    url: `/api/tree/gedcom${check ? "?check=1" : ""}`,
    method: "POST",
    file,
    tooLarge: "This file is too large. A GEDCOM file can be 30 MB at most.",
    wrongType:
      "The site cannot read this file as a family tree. Use a GEDCOM file. Its name ends with “.ged”.",
  });

/** Sends one sound recording of a story or of a recipe to the server. */
export const saveRecording = (
  homeId: string,
  sound: Blob,
  name: string,
  home: "story" | "recipe" = "story",
) =>
  sendFile<{ id: string }>({
    url: `/api/media/${home}/${homeId}/recordings?name=${encodeURIComponent(name)}`,
    method: "POST",
    file: sound,
    tooLarge: "A recording can be 30 MB at most. That is about 30 minutes of speech.",
    wrongType:
      "The site cannot read this file as a recording. Use an M4A, MP3, WAV, Ogg or WebM file.",
  });
