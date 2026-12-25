import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { coreArt, heartArt } from "../src/mail/art.ts";
import { createMailDresser } from "../src/mail/dress.ts";
import { renderMailHtml } from "../src/mail/html.ts";
import { sampleMails } from "../src/mail/samples.ts";
import { PUBLIC_URL, startTestApp, type TestApp } from "./harness.ts";

const theme = { deep: "#204a7a", pictureCid: "tree", year: 2026, fontsUrl: `${PUBLIC_URL}/fonts` };
const mails = sampleMails("nora@example.com", "The Daly & Sons Family", PUBLIC_URL);
const [signIn, , changed, , newEvent, , cancelled, , digest, askStory] = mails;

/** A small crest: a red square. */
const crest = () =>
  sharp({ create: { width: 60, height: 80, channels: 3, background: "#c01818" } })
    .png()
    .toBuffer();

describe("the pictures of the emails", () => {
  it("makes the two pictures with a crest, with initials and with no mark", async () => {
    for (const input of [
      { crest: await crest(), initials: "D", year: 2026 },
      { crest: null, initials: "ÓKB", year: 2031 },
      // The tool has no picture of this letter, and no row for this year.
      { crest: null, initials: "Ж", year: 2400 },
      // A file that is not a picture.
      { crest: Buffer.from("not a picture"), initials: "D", year: 2026 },
    ]) {
      const heart = await sharp(await heartArt(input)).metadata();
      const core = await sharp(await coreArt(input)).metadata();
      expect([heart.format, heart.width, heart.height]).toEqual(["png", 1200, 560]);
      expect([core.format, core.width, core.height]).toEqual(["png", 1200, 290]);
    }
  });

  it("puts the crest at the heart of the tree", async () => {
    const pixel = async (picture: Buffer, left: number, top: number) => {
      const { data } = await sharp(picture)
        .extract({ left, top, width: 1, height: 1 })
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      return [...data];
    };
    const input = { crest: await crest(), initials: "", year: 2026 };
    const [red, green, blue] = await pixel(await heartArt(input), 600, 280);
    expect(red).toBeGreaterThan(150);
    expect(green).toBeLessThan(80);
    expect(blue).toBeLessThan(80);
    const [coreRed, coreGreen] = await pixel(await coreArt(input), 136, 120);
    expect(coreRed).toBeGreaterThan(150);
    expect(coreGreen).toBeLessThan(80);
    // A small file: each email carries its picture.
    expect((await heartArt(input)).length).toBeLessThan(120_000);
    expect((await coreArt(input)).length).toBeLessThan(60_000);
  });
});

describe("the HTML form of an email", () => {
  it("renders each email of the site", () => {
    expect(mails).toHaveLength(11);
    for (const mail of mails) {
      const html = renderMailHtml(mail, theme);
      expect(html).toContain('<img src="cid:tree"');
      // The name of the family is text, and a mail program cannot read it as HTML.
      expect(html).toContain("The Daly &amp; Sons Family");
      expect(html).not.toContain("Daly & Sons");
      expect(html).not.toContain("undefined");
      expect(html).toContain(`${PUBLIC_URL}/fonts/brygada-1918-latin-normal.woff2`);
    }
  });

  it("gives an email that opens the door the look of the sign-in page", () => {
    const html = renderMailHtml(signIn as never, theme);
    expect(html).toContain(">Your sign-in link</h1>");
    expect(html).toContain('bgcolor="#000000"');
    expect(html).not.toContain(theme.deep);
    expect(html).toContain(`<a href="${PUBLIC_URL}/sign-in#token=4mK9pQxZ7vT2cRb8nW5sLhJ3"`);
    // The address is also text, for a mail program that shows no button.
    expect(html).toContain("copy this address into your browser:");
    expect(html).toContain(`>${PUBLIC_URL}/sign-in#token=4mK9pQxZ7vT2cRb8nW5sLhJ3</span>`);
    expect(html).toContain('alt="The rings of a tree"');
  });

  it("gives an email from inside the site the deep colour of the crest", () => {
    const html = renderMailHtml(newEvent as never, theme);
    expect(html).toContain(`bgcolor="${theme.deep}"`);
    expect(html).toContain(">Peg’s 90th birthday</h1>");
    expect(html).toContain("Saturday 16 January 2027 at 3 pm</p>");
    expect(html).toContain("The Skellig Hotel, Dingle</p>");
    expect(html).toContain("Bring your old photos of Nana");
    expect(html).toContain(`<a href="${PUBLIC_URL}/you"`);
    expect(html).toContain("Stop the emails about events</a>");
    expect(html).toContain("to the bark of 2026");
  });

  it("shows no button and no address when the email has no action", () => {
    for (const mail of [changed, cancelled]) {
      const html = renderMailHtml(mail as never, theme);
      expect(html).not.toContain("bgcolor=");
      expect(html).not.toContain("copy this address");
    }
  });

  it("makes each line of the weekly email a row, and a row with an address a link", () => {
    const html = renderMailHtml(digest as never, theme);
    expect(html).toContain(`<a href="${PUBLIC_URL}/stories/1"`);
    expect(html).toContain(">The summer the hay shed burned</span>");
    expect(html).toContain(">A new story. Máire Daly wrote it.</span>");
    expect(html).toContain(">In the next week</h2>");
    // A new member has no page, so the row is not a link.
    expect(html).toMatch(/<td[^>]*><span[^>]*>Finn Daly<\/span>/);
  });

  it("does not let the words of a member become HTML", () => {
    const mail = { ...(askStory as (typeof mails)[number]) };
    mail.blocks = [{ kind: "quote", paragraphs: ['<img src=x onerror="alert(1)">'] }];
    const html = renderMailHtml(mail, theme);
    expect(html).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(html).not.toContain("<img src=x");
  });

  it("has no picture when the server could not make one", () => {
    const html = renderMailHtml(signIn as never, { ...theme, pictureCid: null, fontsUrl: null });
    expect(html).not.toContain("<img");
    expect(html).not.toContain("@font-face");
    expect(html).toContain("The Daly &amp; Sons Family");
  });
});

describe("the look of the family in an email", () => {
  let t: TestApp;
  beforeEach(async () => {
    t = await startTestApp();
  });
  afterEach(() => t.close());

  it("uses the crest and its deep colour, and the initials when the family has no crest", async () => {
    const dress = createMailDresser({ db: t.db, config: t.config });
    await t.db.insert(family).values({ name: "The Daly Family", setupCompletedAt: new Date() });

    const plain = await dress(newEvent as never);
    expect(plain.pictures).toHaveLength(1);
    expect(plain.html).toContain(`cid:${plain.pictures[0]?.cid}`);
    // The default colour of a family with no crest.
    expect(plain.html).toContain('bgcolor="#1d5c3a"');

    await mkdir(path.join(t.mediaDir, "crest"), { recursive: true });
    await writeFile(path.join(t.mediaDir, "crest", "abc.png"), await crest());
    await t.db.update(family).set({ crestPath: "crest/abc.png" });
    const withCrest = await dress(newEvent as never);
    expect(withCrest.html).not.toContain('bgcolor="#1d5c3a"');
    expect(withCrest.pictures[0]?.content.equals(plain.pictures[0]?.content as Buffer)).toBe(false);

    // The door emails have a different picture.
    const door = await dress(signIn as never);
    const size = await sharp(door.pictures[0]?.content).metadata();
    expect(size.height).toBe(560);
  });

  it("sends the email also when the crest file is not there", async () => {
    const dress = createMailDresser({ db: t.db, config: t.config });
    await t.db
      .insert(family)
      .values({ name: "The Daly Family", setupCompletedAt: new Date(), crestPath: "crest/no.png" });
    const dressed = await dress(signIn as never);
    expect(dressed.html).toContain("Your sign-in link");
    expect(dressed.pictures).toHaveLength(1);
  });
});
