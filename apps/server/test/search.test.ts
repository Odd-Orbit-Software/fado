import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { fold, searchWords, snippet } from "../src/features/search/router.ts";
import { startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let nora: Browser;

beforeEach(async () => {
  t = await startTestApp();
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
});
afterEach(() => t.close());

const find = async (text: string) => (await nora.query("search.find", { text })).data;
const person = (givenName: string, more: Record<string, unknown> = {}) =>
  nora.mutate("tree.addPerson", {
    fields: {
      givenName,
      familyName: "Daly",
      birthFamilyName: null,
      knownAs: null,
      sex: null,
      birthDate: null,
      birthPlace: null,
      deathDate: null,
      deathPlace: null,
      isLiving: true,
      ...more,
    },
  });

describe("the words of a search", () => {
  it("have small letters and no accents, and keep the length of the text", () => {
    expect(fold("Seán Ó Súilleabháin")).toBe("sean o suilleabhain");
    expect(fold("Zoë")).toHaveLength(3);
    expect(searchWords("  Seán, a  DINGLE-pier 78 ")).toEqual(["sean", "dingle", "pier", "78"]);
    expect(searchWords("a %")).toEqual([]);
  });

  it("show the part of a story around the first word", () => {
    const body = `${"The summer was long and dry. ".repeat(8)}Then Seán saw the smoke over the hay shed. ${"Nobody slept that night. ".repeat(8)}`;
    const part = snippet(body, ["sean"]);
    expect(part).toContain("Seán saw the smoke");
    expect(part.startsWith("…")).toBe(true);
    expect(part.endsWith("…")).toBe(true);
    expect(part.length).toBeLessThan(150);
    expect(snippet("A short story.", ["story"])).toBe("A short story.");
  });
});

describe("search.find", () => {
  it("finds people, stories, albums, photos and events", async () => {
    await person("Seán", { birthDate: "1962" });
    await person("Margaret", { knownAs: "Peg", birthFamilyName: "O’Shea" });
    const storyId = (
      await nora.mutate("story.create", {
        title: "The hay shed",
        date: "1976",
        body: "Seán saw the smoke first.\n\nThe pier was empty.",
        mentions: [],
        alsoPeople: [],
        ignoredNames: [],
      })
    ).data.id;
    const albumId = (await nora.mutate("album.create", { name: "Dingle pier", date: "1978" })).data
      .id;
    const photoId = (
      await nora.request({
        method: "POST",
        url: `/api/media/album/${albumId}/photos`,
        body: await sharp({ create: { width: 30, height: 20, channels: 3, background: "#777" } })
          .jpeg()
          .toBuffer(),
        type: "application/octet-stream",
      })
    ).json().id;
    await nora.mutate("album.setCaption", { photoId, caption: "Seán at the PIER, 100% wet" });
    const eventId = (
      await nora.mutate("event.create", {
        title: "Dinner",
        date: "2030-01-05",
        time: null,
        place: "The Pier Hotel",
        details: "",
        tell: false,
      })
    ).data.id;

    // A name with no accent finds the name with the accent.
    expect(await find("sean")).toMatchObject({
      people: [{ name: "Seán Daly", birthDate: "1962" }],
      stories: [
        {
          id: storyId,
          title: "The hay shed",
          text: "Seán saw the smoke first. The pier was empty.",
        },
      ],
      albums: [],
      photos: [{ id: photoId, to: `/photos/${albumId}/photo/${photoId}`, from: "Dingle pier" }],
      events: [],
    });
    expect(await find("PIER")).toMatchObject({
      people: [],
      stories: [{ id: storyId }],
      albums: [{ id: albumId, name: "Dingle pier" }],
      photos: [{ id: photoId }],
      events: [{ id: eventId, title: "Dinner" }],
    });
    // Each word must be there. The name at birth and the name that the family uses also count.
    expect((await find("sean pier")).stories).toHaveLength(1);
    expect((await find("sean harbour")).stories).toEqual([]);
    expect((await find("peg")).people).toMatchObject([{ name: "Peg" }]);
    expect((await find("o'shea margaret")).people).toHaveLength(1);
    // A sign of the database is a letter like each other letter.
    expect((await find("100%")).photos).toHaveLength(1);
    expect((await find("5_")).photos).toEqual([]);
    expect(await find(" ")).toEqual({
      people: [],
      stories: [],
      recipes: [],
      albums: [],
      photos: [],
      events: [],
    });

    // A removed thing is not in the results.
    await nora.mutate("story.remove", { id: storyId });
    await nora.mutate("album.remove", { id: albumId });
    expect(await find("pier")).toMatchObject({ stories: [], albums: [], photos: [] });
  });

  it("refuses a visitor", async () => {
    expect((await t.browser().query("search.find", { text: "peg" })).status).toBe(401);
  });
});
