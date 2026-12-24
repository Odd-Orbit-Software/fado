import { readFile } from "node:fs/promises";
import path from "node:path";
import { DEFAULT_INKS, type Inks, inksFromPixels } from "@app/shared";
import sharp from "sharp";

/** The inks of each crest that the server looked at. The name of a crest file changes with its contents. */
const known = new Map<string, Inks>();

/** The two colours of the site for the stored crest. A family with no crest gets the default colours. */
export async function crestInks(mediaDir: string, crestPath: string | null): Promise<Inks> {
  if (crestPath === null) {
    return DEFAULT_INKS;
  }
  const found = known.get(crestPath);
  if (found !== undefined) {
    return found;
  }
  const inks = await readFile(path.join(path.resolve(mediaDir), crestPath))
    // A small copy is sufficient to find the colours, and it is fast.
    .then((bytes) => sharp(bytes).resize(96, 96, { fit: "inside" }).ensureAlpha().raw().toBuffer())
    .then(inksFromPixels)
    .catch(() => DEFAULT_INKS);
  known.set(crestPath, inks);
  return inks;
}
