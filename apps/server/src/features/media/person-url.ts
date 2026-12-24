/** The address of the picture of a person for the browser. The `v` part changes when the picture changes. */
export function pictureUrlFor(personId: string, photoPath: string | null) {
  if (photoPath === null) {
    return null;
  }
  const fileName = photoPath.slice(photoPath.lastIndexOf("/") + 1);
  return `/api/media/person/${personId}/picture?v=${fileName.slice(0, 12)}`;
}

/** The address of a file of a person for the browser. */
export const fileUrlFor = (fileId: string) => `/api/media/file/${fileId}`;
