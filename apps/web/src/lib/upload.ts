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
  file: File;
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

/** Sends one photo of an album, or one photo of a story, to the server. */
export const savePhoto = (homeId: string, photo: File, home: "album" | "story" = "album") =>
  sendFile<{ id: string }>({
    url: `/api/media/${home}/${homeId}/photos`,
    method: "POST",
    file: photo,
    tooLarge: "A photo can be 30 MB at most.",
    wrongType:
      "The site cannot read this file as a photo. Use JPEG, HEIC, PNG, WebP, GIF, TIFF or AVIF.",
  });
