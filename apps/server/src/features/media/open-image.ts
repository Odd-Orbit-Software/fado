import sharp from "sharp";
import { detectFileType } from "./image-type.ts";

type HeicImage = {
  width: number;
  height: number;
  decode(): Promise<{ width: number; height: number; data: Uint8ClampedArray }>;
};
type HeicDecoder = { all(input: { buffer: Uint8Array }): Promise<HeicImage[]> };

/** The decoder is large, so the server loads it for the first HEIC picture and not before. */
let heicDecoder: Promise<HeicDecoder> | undefined;
const loadHeicDecoder = () => {
  // @ts-expect-error The package has no types. The two types above are the part that this file uses.
  heicDecoder ??= import("heic-decode").then((loaded) => (loaded.default ?? loaded) as HeicDecoder);
  return heicDecoder;
};

/**
 * Opens an uploaded picture for the image library. The first bytes give the type of the file.
 * The image library cannot read HEIC, the type of most iPhone photos, so a second decoder reads
 * such a picture first. That decoder turns the picture the correct way up.
 * The promise fails for a file that is not a picture, and for a picture with too many pixels.
 */
export async function openImage(upload: Buffer, maxPixels: number) {
  const type = detectFileType(upload);
  if (type === null || type.extension === "pdf") {
    throw new Error("The file is not a picture.");
  }
  if (type.extension !== "heic") {
    return sharp(upload, { limitInputPixels: maxPixels });
  }
  const [first] = await (await loadHeicDecoder()).all({ buffer: upload });
  if (first === undefined || first.width * first.height > maxPixels) {
    throw new Error("The picture is empty or has too many pixels.");
  }
  const { width, height, data } = await first.decode();
  return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
    raw: { width, height, channels: 4 },
  });
}
