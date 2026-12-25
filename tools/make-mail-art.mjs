// Makes the pictures of the emails in apps/server/src/mail/art.
// Run it from the root folder: node tools/make-mail-art.mjs
//
// The server has no typeface, so this tool draws each piece of text as a picture:
// - heart.png    The rings around the heart of the tree, for the emails that open the door.
// - core.png     The strip from the heart to the bark, with the years 1900, 1950 and 2000.
// - years.png    One row for each year from FIRST_YEAR. The server puts the present year at the bark.
// - letters.png  The capital letters for the initials of a family with no crest.
// - art.json     Where each piece is.
// Each picture has 2 pixels for 1 pixel of the email.

import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, "..");
const sharp = createRequire(path.join(root, "apps/server/package.json"))("sharp");
const out = path.join(root, "apps/server/src/mail/art");
const fonts = path.join(root, "apps/web/src/assets/fonts");
const plates = path.join(root, "apps/web/src/assets/plates");
const plate = JSON.parse(await readFile(path.join(plates, "rings-full.json"), "utf8"));

/** The first year that has a row in years.png, and the number of rows. */
const FIRST_YEAR = 2026;
const YEARS = 120;
/** The heart picture: 1200 by 560. The heart of the tree is at its centre. */
const HEART = { width: 1200, height: 560, scale: 2 / 3 };
/**
 * The core picture: the strip is 1200 by 240, and the years are in the 50 pixels below it.
 * The heart is 136 from the left. The bark is at 1136.
 * BARK is the distance from the heart to the bark on a flat line to the right, in pixels of the plate.
 * RINGS are the distances of the rings that have the labels 1900, 1950 and 2000.
 */
const BARK = 1147;
const RINGS = { 1900: 326, 1950: 527, 2000: 827 };
const CORE = { width: 1200, strip: 240, labels: 50, heartX: 136, barkX: 1136 };
CORE.scale = (CORE.barkX - CORE.heartX) / BARK;

const dataUrl = async (file, mime) =>
  `data:${mime};base64,${(await readFile(file)).toString("base64")}`;
const face = async (family, file, weight) =>
  `@font-face { font-family: "${family}"; font-weight: ${weight}; src: url("${await dataUrl(path.join(fonts, file), "font/woff2")}") format("woff2"); }`;
const style = `
${await face("Commissioner", "commissioner-latin-normal.woff2", "100 900")}
${await face("Brygada 1918", "brygada-1918-latin-normal.woff2", "400 700")}
${await face("Brygada 1918 Ext", "brygada-1918-latin-ext-normal.woff2", "400 700")}
* { margin: 0; padding: 0; box-sizing: border-box; }
body { background: transparent; }
.frame { position: relative; overflow: hidden; background: #fff; }
.frame img { position: absolute; max-width: none; }
.label { position: absolute; font: 500 30px/1 Commissioner; font-variant-numeric: lining-nums tabular-nums; color: #000; white-space: nowrap; }
#years div { width: 112px; height: 38px; padding-top: 4px; text-align: right; font: 700 30px/1 Commissioner; font-variant-numeric: lining-nums tabular-nums; }
#letters { width: 1400px; overflow: hidden; }
#letters span { float: left; width: 280px; height: 420px; text-align: center; font: 600 200px/420px "Brygada 1918", "Brygada 1918 Ext"; color: #000; }
`;

const plateUrl = await dataUrl(path.join(plates, "rings-full.png"), "image/png");
const LETTERS = [
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZÀÁÂÃÄÅÆÇÈÉÊËÌÍÎÏÑÒÓÔÕÖØÙÚÛÜÝŒĆČĎĐĘĚĞİŁŃŇŐŘŚŞŠŤŮŰŹŻŽ",
];
const label = (year, radius) =>
  `<span class="label" style="left:${Math.round(CORE.heartX + radius * CORE.scale)}px; top:${CORE.strip + 10}px; transform:translateX(-50%)">${year}</span>`;

const html = `<!doctype html><meta charset="utf-8"><style>${style}</style>
<div id="heart" class="frame" style="width:${HEART.width}px;height:${HEART.height}px">
  <img src="${plateUrl}" style="width:${plate.size * HEART.scale}px; left:${HEART.width / 2 - plate.heartX * HEART.scale}px; top:${HEART.height / 2 - plate.heartY * HEART.scale}px">
</div>
<div id="core" class="frame" style="width:${CORE.width}px;height:${CORE.strip + CORE.labels}px">
  <div class="frame" style="width:${CORE.width}px;height:${CORE.strip}px">
    <img src="${plateUrl}" style="width:${plate.size * CORE.scale}px; left:${CORE.heartX - plate.heartX * CORE.scale}px; top:${CORE.strip / 2 - plate.heartY * CORE.scale}px">
  </div>
  ${Object.entries(RINGS)
    .map(([year, radius]) => label(year, radius))
    .join("")}
</div>
<div id="years" style="width:112px">${Array.from({ length: YEARS }, (_, i) => `<div>${FIRST_YEAR + i}</div>`).join("")}</div>
<div id="letters">${LETTERS.map((letter) => `<span>${letter}</span>`).join("")}</div>`;

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1400, height: 900 },
  deviceScaleFactor: 1,
});
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(500);

const shot = (id, clear) => page.locator(`#${id}`).screenshot({ omitBackground: clear });
/** A black and white picture with few greys: a small file. */
const grey = (buffer) =>
  sharp(buffer)
    .flatten({ background: "#ffffff" })
    .greyscale()
    .png({ palette: true, colours: 16, compressionLevel: 9 })
    .toBuffer();

await writeFile(path.join(out, "heart.png"), await grey(await shot("heart", false)));
await writeFile(path.join(out, "core.png"), await grey(await shot("core", false)));
await writeFile(
  path.join(out, "years.png"),
  await sharp(await shot("years", true))
    .png({ compressionLevel: 9 })
    .toBuffer(),
);

// The letters. A letter that the two files of the typeface do not have gets no picture.
const boxes = await page.evaluate(() => {
  const probe = document.createElement("canvas").getContext("2d");
  const width = (letter, last) => {
    probe.font = `600 200px "Brygada 1918", "Brygada 1918 Ext", ${last}`;
    return probe.measureText(letter).width;
  };
  // Each letter has a cell of 280 by 420, and a row has 5 cells.
  return [...document.querySelectorAll("#letters span")].map((span, index) => {
    const letter = span.textContent;
    return {
      letter,
      x: (index % 5) * 280,
      y: Math.floor(index / 5) * 420,
      w: 280,
      h: 420,
      known: width(letter, "serif") === width(letter, "monospace"),
    };
  });
});
const sheet = await sharp(await shot("letters", true))
  .raw()
  .toBuffer({ resolveWithObject: true });
await browser.close();

/** The top of a capital letter with no accent, and the line that the letters stand on. */
const cut = async (box) => {
  // The cut and the trim are two steps: one step with both gives an error at the edge of the sheet.
  const cell = await sharp(sheet.data, { raw: sheet.info })
    .extract({ left: box.x, top: box.y, width: box.w, height: box.h })
    .png()
    .toBuffer();
  const { data, info } = await sharp(cell)
    .trim({ background: { r: 0, g: 0, b: 0, alpha: 0 }, threshold: 1 })
    .png()
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, top: -(info.trimOffsetTop ?? 0) };
};
const flat = await cut(boxes.find((box) => box.letter === "H"));
const glyphs = {};
const pieces = [];
let x = 0;
let tall = 0;
for (const box of boxes) {
  if (!box.known) {
    console.log("no picture for", box.letter);
    continue;
  }
  const piece = await cut(box).catch((error) => {
    console.log("FAIL", JSON.stringify(box), sheet.info.width, sheet.info.height, error.message);
    process.exit(1);
  });
  // `up` is how far the letter goes above the top of a capital letter with no accent.
  glyphs[box.letter] = { x, w: piece.width, h: piece.height, up: flat.top - piece.top };
  pieces.push({ input: piece.data, left: x, top: 0 });
  x += piece.width + 2;
  tall = Math.max(tall, piece.height);
}
await sharp({
  create: { width: x, height: tall, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
})
  .composite(pieces)
  .png({ compressionLevel: 9 })
  .toFile(path.join(out, "letters.png"));

await writeFile(
  path.join(out, "art.json"),
  `${JSON.stringify(
    {
      heart: { width: HEART.width, height: HEART.height },
      core: {
        width: CORE.width,
        height: CORE.strip + CORE.labels,
        strip: CORE.strip,
        heartX: CORE.heartX,
        barkX: CORE.barkX,
      },
      years: { first: FIRST_YEAR, count: YEARS, width: 112, height: 38 },
      letters: { capHeight: flat.height, glyphs },
    },
    null,
    2,
  )}\n`,
);
console.log("made", Object.keys(glyphs).length, "letters, cap height", flat.height);
