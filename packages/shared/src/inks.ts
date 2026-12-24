import { z } from "zod";

/**
 * The two colours of a family's site. Both come from the crest of the family.
 * `deep` is dark: white text on it is easy to read. `bright` is light: black text on it is easy to read.
 */
export const inksSchema = z.object({
  deep: z.string().regex(/^#[0-9a-f]{6}$/),
  bright: z.string().regex(/^#[0-9a-f]{6}$/),
});
export type Inks = z.infer<typeof inksSchema>;

/** The colours of a family that has no crest, or a crest with no colour: leaf green and gold. */
export const DEFAULT_INKS: Inks = { deep: "#1d5c3a", bright: "#f1c232" };

type Rgb = [number, number, number];

/** The number of hue groups. Each group is 15 degrees wide. */
const GROUPS = 24;
/** A pixel with less colour than this is grey, white or black. It gives no ink. */
const LEAST_COLOUR = 0.25;
/** Two inks must differ by this many hue groups or more (45 degrees). */
const LEAST_HUE_STEP = 3;
/** The contrast that text needs on an ink (WCAG AA for small text, with room to spare). */
const TEXT_CONTRAST = 5.5;

const channel = (value: number) => {
  const part = value / 255;
  return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
};

/** The relative luminance of a colour, from 0 (black) to 1 (white). */
export const luminanceOf = ([r, g, b]: Rgb) =>
  0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

/** The hue of a colour in degrees, from 0 to 360. */
function hueOf([r, g, b]: Rgb) {
  const max = Math.max(r, g, b);
  const span = max - Math.min(r, g, b);
  if (span === 0) {
    return 0;
  }
  const sixth =
    max === r ? ((g - b) / span) % 6 : max === g ? (b - r) / span + 2 : (r - g) / span + 4;
  return (sixth * 60 + 360) % 360;
}

const toHex = (colour: Rgb) =>
  `#${colour.map((value) => Math.round(value).toString(16).padStart(2, "0")).join("")}`;

/** Mixes a colour with black or with white until its luminance passes the limit. */
function shade(colour: Rgb, toward: 0 | 255, isDone: (luminance: number) => boolean): Rgb {
  let mixed = colour;
  for (let step = 0; step <= 20 && !isDone(luminanceOf(mixed)); step++) {
    const share = step / 20;
    mixed = colour.map((value) => value + (toward - value) * share) as Rgb;
  }
  return mixed;
}

/**
 * Finds the two inks of a crest. `pixels` holds red, green, blue and opacity for each pixel.
 *
 * The function sorts the coloured pixels into hue groups and takes the two strongest groups
 * that are different hues. The darker one becomes `deep` and the lighter one becomes `bright`.
 * A crest with one hue gives a dark and a light shade of that hue. Each ink is then made
 * darker or lighter until text on it is easy to read. A crest with no colour gives the default inks.
 */
export function inksFromPixels(pixels: Uint8Array | Uint8ClampedArray): Inks {
  const weight = new Float64Array(GROUPS);
  const mixWeight = new Float64Array(GROUPS);
  const sums = Array.from({ length: GROUPS }, () => [0, 0, 0] as Rgb);
  for (let at = 0; at + 3 < pixels.length; at += 4) {
    const colour: Rgb = [pixels[at] ?? 0, pixels[at + 1] ?? 0, pixels[at + 2] ?? 0];
    const top = Math.max(...colour);
    const strength = (top - Math.min(...colour)) / 255;
    if ((pixels[at + 3] ?? 0) < 128 || strength < LEAST_COLOUR) {
      continue;
    }
    const group = Math.floor(hueOf(colour) / (360 / GROUPS)) % GROUPS;
    // A vivid pixel counts for more than a dull pixel when the function ranks the hues.
    weight[group] = (weight[group] ?? 0) + strength * strength;
    // In one hue, the vivid and light pixels give the ink. The shading of the crest does not make it muddy.
    const share = ((strength * top) / 255) ** 4;
    mixWeight[group] = (mixWeight[group] ?? 0) + share;
    const sum = sums[group] as Rgb;
    sum[0] += colour[0] * share;
    sum[1] += colour[1] * share;
    sum[2] += colour[2] * share;
  }

  const order = Array.from(weight.keys()).sort((a, b) => (weight[b] ?? 0) - (weight[a] ?? 0));
  const first = order[0] as number;
  const total = weight.reduce((sum, value) => sum + value, 0);
  if ((weight[first] ?? 0) === 0) {
    return DEFAULT_INKS;
  }
  const colourOf = (group: number): Rgb => {
    const share = mixWeight[group] as number;
    return (sums[group] as Rgb).map((value) => value / share) as Rgb;
  };
  const hueStep = (a: number, b: number) => Math.min(Math.abs(a - b), GROUPS - Math.abs(a - b));
  // A second hue counts only if it is a real part of the crest, not a few stray pixels.
  const second = order.find(
    (group) => hueStep(group, first) >= LEAST_HUE_STEP && (weight[group] ?? 0) >= total * 0.04,
  );

  const one = colourOf(first);
  const two = second === undefined ? one : colourOf(second);
  const [dark, light] = luminanceOf(one) <= luminanceOf(two) ? [one, two] : [two, one];
  // Contrast with white is 1.05 / (L + 0.05). Contrast with black is (L + 0.05) / 0.05.
  const deep = shade(dark, 0, (luminance) => 1.05 / (luminance + 0.05) >= TEXT_CONTRAST);
  const bright = shade(light, 255, (luminance) => (luminance + 0.05) / 0.05 >= TEXT_CONTRAST + 2);
  return { deep: toHex(deep), bright: toHex(bright) };
}
