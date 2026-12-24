import sharp from "sharp";

/** The sizes of the icon that browsers and phones ask for, in pixels. */
export const ICON_SIZES = [64, 180, 192, 512] as const;
export type IconSize = (typeof ICON_SIZES)[number];

/**
 * The icon of an install with no crest: the rings of a trunk, with one ring in gold.
 * It has no letters, so the server needs no typeface to draw it.
 */
function ringsIcon(size: number, share: number) {
  const rings = [0.14, 0.3, 0.46, 0.62, 0.78, 0.94];
  const radius = (size * share) / 2;
  const circles = rings
    .map((part, index) => {
      const isGold = index === rings.length - 2;
      return `<circle cx="${size / 2}" cy="${size / 2}" r="${(radius * part).toFixed(2)}" fill="none" stroke="${isGold ? "#f1c232" : "#000000"}" stroke-width="${(size * (isGold ? 0.03 : 0.014)).toFixed(2)}"/>`;
    })
    .join("");
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">${circles}</svg>`,
  );
}

/**
 * Makes the icon of the site as a PNG picture: the crest on a white square.
 * A phone cuts a "maskable" icon to a circle or to a rounded square, so the crest of
 * that icon is smaller and stays in the safe area.
 */
export async function makeIcon(crest: Buffer | null, size: IconSize, maskable: boolean) {
  const share = maskable ? 0.58 : 0.8;
  const box = Math.round(size * share);
  const mark =
    crest === null
      ? await sharp(ringsIcon(size, share)).png().toBuffer()
      : await sharp(crest).resize({ width: box, height: box, fit: "inside" }).png().toBuffer();
  return sharp({
    create: { width: size, height: size, channels: 4, background: "#ffffff" },
  })
    .composite([{ input: mark, gravity: "centre" }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/**
 * The short name of the site below the icon on a phone. A phone shows about 12 letters.
 * "The McKinney Family" becomes "McKinney".
 */
export function shortName(familyName: string) {
  const core = familyName
    .trim()
    .replace(/^the\s+/i, "")
    .replace(/\s+family$/i, "")
    .trim();
  const name = core === "" ? familyName.trim() : core;
  return name.length <= 12 ? name : name.slice(0, 12).trim();
}
