/** The addresses of a photo for the browser: the small picture for a list and the large picture. */
export const photoUrlsFor = (photoId: string) => ({
  smallUrl: `/api/media/photo/${photoId}/small`,
  fullUrl: `/api/media/photo/${photoId}/full`,
});
