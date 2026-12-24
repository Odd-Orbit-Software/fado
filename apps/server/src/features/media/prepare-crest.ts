import sharp from "sharp";

/** The longest side of a stored crest, in pixels. A larger picture gets smaller. */
const MAX_SIDE = 800;
/** A picture with more pixels than this is refused, so that a small file cannot fill the memory. */
const MAX_INPUT_PIXELS = 40_000_000;
/** A pixel is "almost white" when each of its colours is this value or more. */
const ALMOST_WHITE = 236;
/** The background is removed only if this part of the outer edge is almost white or clear. */
const EDGE_SHARE = 0.9;

/**
 * Makes an uploaded picture into the crest that the site stores.
 *
 * - The picture is made smaller if it is very large.
 * - A white or almost white background becomes clear, so that no box shows around the crest.
 *   Only the white that touches the outer edge is removed. White inside the crest stays.
 * - The result is a new WebP file, which is small enough for a phone on a slow connection.
 *   Nothing from the uploaded file is kept, so facts such as the place where a photo was
 *   taken do not stay in it.
 *
 * It rejects if the bytes are not a picture that can be read.
 */
export async function prepareCrest(upload: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(upload, { limitInputPixels: MAX_INPUT_PIXELS })
    .rotate()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
    .toColourspace("srgb")
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  clearBackground(data, width, height);
  return sharp(data, { raw: { width, height, channels: 4 } })
    .webp({ quality: 88, alphaQuality: 100, effort: 5 })
    .toBuffer();
}

/** Makes the almost white area that touches the outer edge clear. `pixels` is RGBA. */
function clearBackground(pixels: Buffer, width: number, height: number) {
  const isGround = (index: number) => {
    const at = index * 4;
    return (
      pixels[at + 3] === 0 ||
      ((pixels[at] ?? 0) >= ALMOST_WHITE &&
        (pixels[at + 1] ?? 0) >= ALMOST_WHITE &&
        (pixels[at + 2] ?? 0) >= ALMOST_WHITE)
    );
  };

  const edge: number[] = [];
  for (let x = 0; x < width; x++) {
    edge.push(x, (height - 1) * width + x);
  }
  for (let y = 1; y < height - 1; y++) {
    edge.push(y * width, y * width + width - 1);
  }
  const groundOnEdge = edge.filter(isGround);
  // A photo, or a crest on a coloured ground, has no white background to remove.
  if (groundOnEdge.length < edge.length * EDGE_SHARE) {
    return;
  }

  const seen = new Uint8Array(width * height);
  const stack = groundOnEdge;
  for (const index of stack) {
    seen[index] = 1;
  }
  while (stack.length > 0) {
    const index = stack.pop() as number;
    pixels[index * 4 + 3] = 0;
    const x = index % width;
    const next = [
      x > 0 ? index - 1 : -1,
      x < width - 1 ? index + 1 : -1,
      index - width,
      index + width,
    ];
    for (const neighbour of next) {
      if (
        neighbour >= 0 &&
        neighbour < seen.length &&
        seen[neighbour] === 0 &&
        isGround(neighbour)
      ) {
        seen[neighbour] = 1;
        stack.push(neighbour);
      }
    }
  }
}
