import { describe, expect, it } from "vitest";
import { DEFAULT_INKS, inksFromPixels, luminanceOf } from "../src/inks.ts";

type Rgb = [number, number, number];

/** Pixels of the given colours. Each entry is a colour and the number of pixels with it. */
function pixels(...areas: [Rgb | "clear", number][]) {
  const bytes: number[] = [];
  for (const [colour, count] of areas) {
    for (let i = 0; i < count; i++) {
      bytes.push(...(colour === "clear" ? [255, 0, 0, 0] : [...colour, 255]));
    }
  }
  return new Uint8Array(bytes);
}

const rgbOf = (hex: string) =>
  [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as Rgb;
const onWhite = (hex: string) => 1.05 / (luminanceOf(rgbOf(hex)) + 0.05);
const onBlack = (hex: string) => (luminanceOf(rgbOf(hex)) + 0.05) / 0.05;

describe("inksFromPixels", () => {
  it("takes the dark hue as the deep ink and the light hue as the bright ink", () => {
    const inks = inksFromPixels(
      pixels([[2, 95, 31], 500], [[252, 210, 3], 200], [[5, 9, 6], 900], [[242, 242, 243], 300]),
    );
    expect(inks).toEqual({ deep: "#025f1f", bright: "#fcd203" });
  });

  it("ignores clear pixels, greys, black and white", () => {
    expect(inksFromPixels(pixels(["clear", 500], [[90, 90, 93], 200], [[0, 0, 0], 100]))).toEqual(
      DEFAULT_INKS,
    );
  });

  it("gives a dark shade and a light shade when the crest has one hue", () => {
    const inks = inksFromPixels(pixels([[200, 30, 30], 400], [[250, 250, 250], 400]));
    expect(onWhite(inks.deep)).toBeGreaterThanOrEqual(5.5);
    expect(onBlack(inks.bright)).toBeGreaterThanOrEqual(7.5);
    expect(inks.deep).not.toBe(inks.bright);
  });

  it("makes each ink dark or light enough for text", () => {
    // A pale yellow and a mid orange: neither is dark enough for white text as it is.
    const inks = inksFromPixels(
      pixels([[255, 235, 120], 300], [[255, 140, 0], 300], [[60, 120, 255], 300]),
    );
    expect(onWhite(inks.deep)).toBeGreaterThanOrEqual(5.5);
    expect(onBlack(inks.bright)).toBeGreaterThanOrEqual(7.5);
  });

  it("does not take a few stray pixels as the second ink", () => {
    const inks = inksFromPixels(pixels([[2, 95, 31], 1000], [[255, 0, 0], 3]));
    expect(rgbOf(inks.bright)[1]).toBeGreaterThan(rgbOf(inks.bright)[0]);
  });
});
