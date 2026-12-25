import { readFile } from "node:fs/promises";
import sharp from "sharp";

/**
 * The pictures at the top of the emails. `tools/make-mail-art.mjs` makes the files in `art`.
 * The server has no typeface, so each piece of text is a picture from that tool.
 * Each picture has 2 pixels for 1 pixel of the email.
 */
type ArtFacts = {
  heart: { width: number; height: number };
  core: { width: number; height: number; strip: number; heartX: number; barkX: number };
  years: { first: number; count: number; width: number; height: number };
  letters: {
    capHeight: number;
    glyphs: Record<string, { x: number; w: number; h: number; up: number }>;
  };
};

const file = (name: string) => readFile(new URL(`./art/${name}`, import.meta.url));
let loaded: Promise<{
  facts: ArtFacts;
  heart: Buffer;
  core: Buffer;
  years: Buffer;
  letters: Buffer;
}> | null = null;
const art = () => {
  loaded ??= Promise.all([
    file("art.json"),
    file("heart.png"),
    file("core.png"),
    file("years.png"),
    file("letters.png"),
  ]).then(([facts, heart, core, years, letters]) => ({
    facts: JSON.parse(facts.toString("utf8")) as ArtFacts,
    heart,
    core,
    years,
    letters,
  }));
  return loaded;
};

export type ArtInput = {
  /** The crest of the family. Null for a family with no crest. */
  crest: Buffer | null;
  /** The initials of the family, for a family with no crest: 3 letters at most. */
  initials: string;
  /** The present year. It is the label of the bark. */
  year: number;
};

type Piece = { input: Buffer; left: number; top: number };

/**
 * The mark at the heart of the tree: the crest, or the initials of the family, or a black dot.
 * `box` is the largest size of the crest. `caps` are the heights of a capital letter
 * for one, two and three initials.
 */
async function heartMark(
  input: ArtInput,
  centre: { x: number; y: number },
  box: { width: number; height: number },
  caps: [number, number, number],
): Promise<Piece[]> {
  if (input.crest !== null) {
    const crest = await sharp(input.crest)
      .rotate()
      .resize({ width: box.width, height: box.height, fit: "inside" })
      .png()
      .toBuffer({ resolveWithObject: true })
      .catch(() => null);
    if (crest !== null) {
      return [
        {
          input: crest.data,
          left: Math.round(centre.x - crest.info.width / 2),
          top: Math.round(centre.y - crest.info.height / 2),
        },
      ];
    }
  }

  const { facts, letters } = await art();
  const glyphs = Array.from(input.initials)
    .slice(0, 3)
    .map((letter) => facts.letters.glyphs[letter]);
  if (glyphs.length === 0 || glyphs.some((glyph) => glyph === undefined)) {
    // The tool has no picture of a letter, or the family has no initials.
    const size = Math.round(caps[0] * 0.3);
    const dot = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#000000"/></svg>`,
    );
    return [
      {
        input: await sharp(dot).png().toBuffer(),
        left: Math.round(centre.x - size / 2),
        top: Math.round(centre.y - size / 2),
      },
    ];
  }

  const cap = caps[glyphs.length - 1] ?? caps[2];
  const scale = cap / facts.letters.capHeight;
  const gap = cap * 0.1;
  const sized = await Promise.all(
    glyphs.map(async (glyph) => {
      const known = glyph ?? { x: 0, w: 1, h: 1, up: 0 };
      const piece = await sharp(letters)
        .extract({ left: known.x, top: 0, width: known.w, height: known.h })
        .resize({ height: Math.max(1, Math.round(known.h * scale)) })
        .png()
        .toBuffer({ resolveWithObject: true });
      return { data: piece.data, width: piece.info.width, up: known.up * scale };
    }),
  );
  const width = sized.reduce((sum, piece) => sum + piece.width, 0) + gap * (sized.length - 1);
  let left = centre.x - width / 2;
  return sized.map((piece) => {
    const placed = {
      input: piece.data,
      left: Math.round(left),
      // The top of a capital letter with no accent is half of `cap` above the centre.
      top: Math.round(centre.y - cap / 2 - piece.up),
    };
    left += piece.width + gap;
    return placed;
  });
}

/** A PNG file with few colours. The rings are black lines, so the file stays small. */
const finish = (base: Buffer, pieces: Piece[]) =>
  sharp(base)
    .toColourspace("srgb")
    .composite(pieces)
    .png({ palette: true, colours: 96, dither: 0.6, compressionLevel: 9, effort: 8 })
    .toBuffer();

/** The rings around the heart of the tree, for the emails that open the door of the site. */
export async function heartArt(input: ArtInput) {
  const { facts, heart } = await art();
  const centre = { x: facts.heart.width / 2, y: facts.heart.height / 2 };
  return finish(heart, await heartMark(input, centre, { width: 250, height: 300 }, [134, 104, 78]));
}

/** The strip from the heart of the tree to the bark, with the years, for the emails from inside the site. */
export async function coreArt(input: ArtInput) {
  const { facts, core, years } = await art();
  const centre = { x: facts.core.heartX, y: facts.core.strip / 2 };
  const pieces = await heartMark(input, centre, { width: 160, height: 192 }, [84, 62, 46]);
  const row = input.year - facts.years.first;
  if (row >= 0 && row < facts.years.count) {
    pieces.push({
      input: await sharp(years)
        .extract({
          left: 0,
          top: row * facts.years.height,
          width: facts.years.width,
          height: facts.years.height,
        })
        .png()
        .toBuffer(),
      // The year ends at the outer edge of the bark.
      left: facts.core.barkX + 2 - facts.years.width,
      top: facts.core.strip + 6,
    });
  }
  return finish(core, pieces);
}
