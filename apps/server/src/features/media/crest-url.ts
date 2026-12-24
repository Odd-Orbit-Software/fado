export const CREST_URL = "/api/media/crest";

/** The address of the crest for the browser. The `v` part changes when the crest changes. */
export function crestUrlFor(crestPath: string | null) {
  if (crestPath === null) {
    return null;
  }
  const fileName = crestPath.slice(crestPath.lastIndexOf("/") + 1);
  return `${CREST_URL}?v=${fileName.slice(0, 12)}`;
}
