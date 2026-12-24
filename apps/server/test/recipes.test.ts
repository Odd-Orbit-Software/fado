import { readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { account, family } from "../src/db/schema.ts";
import { sendDigest } from "../src/features/digest/digest.ts";
import { startTestApp, type TestApp } from "./harness.ts";
import { unzip } from "./unzip.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let nora: Browser;
let sean: Browser;
let admin: Browser;

const PEG = "00000000-0000-4000-8000-000000000001";

const FIELDS = {
  title: "Brown bread",
  personId: PEG,
  note: "Peg made this bread each Saturday.",
  serves: "One loaf",
  ingredients: ["450 g wholemeal flour", "1 teaspoon of bread soda", "400 ml buttermilk"],
  steps: ["Mix the flour and the soda.", "Add the buttermilk.", "Bake for 45 minutes."],
};
const STORY = {
  title: "The hay shed",
  date: "1976",
  body: "Smoke.",
  mentions: [],
  alsoPeople: [],
  ignoredNames: [],
};
/** The first bytes of a WebM file, then 2,000 bytes. The site does not decode a recording. */
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]);

beforeEach(async () => {
  t = await startTestApp();
  await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
  sean = t.browser();
  await sean.signInAs((await t.addAccount({ email: "sean@example.com", name: "Seán" })).id);
  admin = t.browser();
  await admin.signInAs(
    (await t.addAccount({ email: "admin@example.com", name: "Áine", role: "admin" })).id,
  );
});
afterEach(() => t.close());

async function write(fields: Record<string, unknown> = {}) {
  const created = await nora.mutate("recipe.create", { ...FIELDS, ...fields });
  expect(created.message).toBeUndefined();
  return created.data.id as string;
}
const read = async (id: string) => (await nora.query("recipe.get", { id })).data;
const picture = (background = "#786040") =>
  sharp({ create: { width: 300, height: 200, channels: 3, background } })
    .jpeg()
    .toBuffer();
const addPhoto = async (browser: Browser, recipeId: string) =>
  browser.request({
    method: "POST",
    url: `/api/media/recipe/${recipeId}/photos`,
    body: await picture(),
    type: "application/octet-stream",
  });
const addRecording = (browser: Browser, recipeId: string, name = "Peg says how") =>
  browser.request({
    method: "POST",
    url: `/api/media/recipe/${recipeId}/recordings?name=${encodeURIComponent(name)}`,
    body: WEBM,
    type: "application/octet-stream",
  });
const files = (folder: string) => readdir(path.join(t.mediaDir, folder)).catch(() => []);

describe("recipes", () => {
  it("writes a recipe that each member reads", async () => {
    const id = await write();
    expect((await sean.query("recipe.get", { id })).data).toMatchObject({
      ...FIELDS,
      createdByName: "Nora",
      updatedByName: "Nora",
      isChanged: false,
      versions: [],
      photos: [],
      recordings: [],
      stories: [],
    });
    expect((await t.browser().query("recipe.get", { id })).status).toBe(401);
    expect((await t.browser().query("recipe.list")).status).toBe(401);
    expect((await nora.query("recipe.get", { id: PEG })).status).toBe(404);
  });

  it("lists the recipes by name, each with the start of its ingredients", async () => {
    const bread = await write();
    const apple = await write({ title: "Apple tart", personId: null, serves: "" });
    expect((await sean.query("recipe.list")).data).toMatchObject([
      { id: apple, title: "Apple tart", personId: null, serves: "" },
      {
        id: bread,
        title: "Brown bread",
        personId: PEG,
        serves: "One loaf",
        excerpt: "450 g wholemeal flour, 1 teaspoon of bread soda, 400 ml buttermilk",
        createdByName: "Nora",
      },
    ]);
  });

  it("needs a name, an ingredient and a step", async () => {
    expect((await nora.mutate("recipe.create", { ...FIELDS, title: " " })).status).toBe(400);
    expect((await nora.mutate("recipe.create", { ...FIELDS, ingredients: [] })).status).toBe(400);
    expect((await nora.mutate("recipe.create", { ...FIELDS, steps: [" "] })).status).toBe(400);
    expect((await nora.mutate("recipe.create", { ...FIELDS, personId: "peg" })).status).toBe(400);
    expect((await t.browser().mutate("recipe.create", FIELDS)).status).toBe(401);
  });

  it("keeps each earlier version, and puts one back", async () => {
    const id = await write();
    await sean.mutate("recipe.update", {
      id,
      ...FIELDS,
      title: "Peg's brown bread",
      ingredients: [...FIELDS.ingredients, "1 teaspoon of salt"],
    });
    const changed = await read(id);
    expect(changed).toMatchObject({
      title: "Peg's brown bread",
      updatedByName: "Seán",
      createdByName: "Nora",
      isChanged: true,
      versions: [{ title: "Brown bread", writtenByName: "Nora" }],
    });
    expect(changed.ingredients).toHaveLength(4);

    await nora.mutate("recipe.putBack", { id, versionId: changed.versions[0].id });
    const back = await read(id);
    expect(back).toMatchObject({ title: "Brown bread", ingredients: FIELDS.ingredients });
    // The version that Seán wrote is not lost.
    expect(back.versions).toMatchObject([
      { title: "Peg's brown bread", writtenByName: "Seán" },
      { title: "Brown bread", writtenByName: "Nora" },
    ]);
    expect((await nora.mutate("recipe.putBack", { id, versionId: id })).status).toBe(404);
  });

  it("removes a recipe and puts it back", async () => {
    const id = await write();
    await sean.mutate("recipe.remove", { id });
    expect((await nora.query("recipe.get", { id })).status).toBe(404);
    expect((await nora.query("recipe.list")).data).toEqual([]);
    expect((await nora.mutate("recipe.update", { id, ...FIELDS })).status).toBe(404);
    expect((await nora.mutate("recipe.remove", { id })).status).toBe(404);

    await nora.mutate("recipe.restore", { id });
    expect((await read(id)).title).toBe("Brown bread");
    expect((await nora.mutate("recipe.restore", { id })).status).toBe(404);
  });

  it("has photos, with people and comments, as a story has", async () => {
    const id = await write();
    const sent = await addPhoto(sean, id);
    expect(sent.statusCode).toBe(200);
    const photoId = sent.json().id;
    expect((await addPhoto(t.browser(), id)).statusCode).toBe(401);
    expect((await addPhoto(nora, PEG)).statusCode).toBe(404);

    expect((await read(id)).photos).toMatchObject([{ id: photoId, width: 300, height: 200 }]);
    const small = await nora.request({ method: "GET", url: `/api/media/photo/${photoId}/small` });
    expect(small.statusCode).toBe(200);

    // A person on the tree who is in the photo gets it on their page.
    const pegId = (
      await nora.mutate("tree.addPerson", {
        fields: {
          givenName: "Peg",
          familyName: "Daly",
          birthFamilyName: null,
          knownAs: null,
          sex: null,
          birthDate: null,
          birthPlace: null,
          deathDate: null,
          deathPlace: null,
          isLiving: false,
        },
      })
    ).data.id;
    await nora.mutate("album.setPhotoPeople", { photoId, people: [pegId] });
    expect((await nora.query("album.ofPerson", { personId: pegId })).data).toMatchObject([
      { id: photoId, to: `/recipes/${id}/photo/${photoId}`, from: "Brown bread" },
    ]);
    await sean.mutate("comment.add", { on: { photoId }, body: "The card is in her hand." });
    expect((await nora.query("comment.list", { photoId })).data).toHaveLength(1);

    // The photo of a removed recipe is not on the site.
    await nora.mutate("recipe.remove", { id });
    expect(
      (await nora.request({ method: "GET", url: `/api/media/photo/${photoId}/small` })).statusCode,
    ).toBe(404);
    expect((await nora.query("album.ofPerson", { personId: pegId })).data).toEqual([]);
    expect((await addPhoto(nora, id)).statusCode).toBe(404);
    expect((await sean.mutate("comment.add", { on: { photoId }, body: "Late." })).status).toBe(404);
  });

  it("has recordings, which a member removes and puts back", async () => {
    const id = await write();
    const sent = await addRecording(nora, id);
    expect(sent.statusCode).toBe(200);
    const { id: soundId, url } = sent.json();
    expect((await read(id)).recordings).toMatchObject([
      { id: soundId, name: "Peg says how", addedByName: "Nora", url },
    ]);
    expect((await nora.request({ method: "GET", url })).rawPayload.equals(WEBM)).toBe(true);
    expect(await files(`recipe/${id}`)).toHaveLength(1);
    expect((await addRecording(nora, PEG)).statusCode).toBe(404);

    await sean.mutate("story.removeRecording", { id: soundId });
    expect((await read(id)).recordings).toEqual([]);
    expect((await admin.query("bin.list")).data.recordings).toMatchObject([
      { id: soundId, name: "Peg says how", from: "Brown bread" },
    ]);
    await sean.mutate("story.restoreRecording", { id: soundId });
    expect((await read(id)).recordings).toHaveLength(1);

    await nora.mutate("recipe.remove", { id });
    expect((await nora.request({ method: "GET", url })).statusCode).toBe(404);
  });

  it("has comments", async () => {
    const id = await write();
    await sean.mutate("comment.add", { on: { recipeId: id }, body: " I use more soda. " });
    expect((await nora.query("comment.list", { recipeId: id })).data).toMatchObject([
      { body: "I use more soda.", byName: "Seán" },
    ]);
    expect((await nora.mutate("comment.add", { on: { recipeId: PEG }, body: "?" })).status).toBe(
      404,
    );
    await nora.mutate("recipe.remove", { id });
    expect((await nora.mutate("comment.add", { on: { recipeId: id }, body: "?" })).status).toBe(
      404,
    );
  });

  it("is part of a story, and the story shows the recipe", async () => {
    const id = await write();
    const storyId = (await nora.mutate("story.create", STORY)).data.id;
    const link = { recipeId: id, storyId };
    await sean.mutate("recipe.addToStory", link);
    // A second time changes nothing.
    await nora.mutate("recipe.addToStory", link);

    expect((await read(id)).stories).toEqual([
      { id: storyId, title: "The hay shed", date: "1976" },
    ]);
    expect((await nora.query("story.get", { id: storyId })).data.recipes).toEqual([
      { id, title: "Brown bread" },
    ]);
    expect((await nora.mutate("recipe.addToStory", { recipeId: id, storyId: PEG })).status).toBe(
      404,
    );
    expect((await nora.mutate("recipe.addToStory", { recipeId: PEG, storyId })).status).toBe(404);

    // A removed story or a removed recipe is not in the list of the other.
    await nora.mutate("story.remove", { id: storyId });
    expect((await read(id)).stories).toEqual([]);
    await nora.mutate("story.restore", { id: storyId });
    await nora.mutate("recipe.remove", { id });
    expect((await nora.query("story.get", { id: storyId })).data.recipes).toEqual([]);
    await nora.mutate("recipe.restore", { id });

    await sean.mutate("recipe.removeFromStory", link);
    expect((await read(id)).stories).toEqual([]);
    expect((await nora.query("story.get", { id: storyId })).data.recipes).toEqual([]);
  });
});

describe("the recipes of a person", () => {
  it("go to the person who stays when a member merges two people", async () => {
    const add = async (givenName: string) =>
      (
        await nora.mutate("tree.addPerson", {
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
            isLiving: false,
          },
        })
      ).data.id as string;
    const keepId = await add("Peg");
    const otherId = await add("Margaret");
    const id = await write({ personId: otherId });
    await nora.mutate("recipe.update", { id, ...FIELDS, personId: otherId, title: "Soda bread" });

    const merged = await admin.mutate("tree.mergePeople", { keepId, otherId });
    expect(merged.message).toBeUndefined();
    expect((await read(id)).personId).toBe(keepId);
    // An earlier version also has the person who stays.
    await nora.mutate("recipe.putBack", { id, versionId: (await read(id)).versions[0].id });
    expect(await read(id)).toMatchObject({ title: "Brown bread", personId: keepId });
  });
});

describe("recipe.ask", () => {
  it("sends a member an email with a link to the form for the recipe", async () => {
    const pegId = (
      await nora.mutate("tree.addPerson", {
        fields: {
          givenName: "Peg",
          familyName: "Daly",
          birthFamilyName: null,
          knownAs: null,
          sex: null,
          birthDate: null,
          birthPlace: null,
          deathDate: null,
          deathPlace: null,
          isLiving: false,
        },
      })
    ).data.id;
    const seanId = (await sean.query("auth.me")).data.id;
    const noraId = (await nora.query("auth.me")).data.id;

    const asked = await nora.mutate("recipe.ask", {
      personId: pegId,
      toAccountId: seanId,
      question: "Do you have the card for the brown bread?",
    });
    expect(asked.data).toEqual({ sent: true, toName: "Seán" });
    const mail = t.sent.at(-1);
    expect(mail?.to).toBe("sean@example.com");
    expect(mail?.subject).toBe("Nora asks you for a recipe of Peg Daly");
    expect(mail?.text).toContain("Do you have the card for the brown bread?");
    expect(mail?.text).toContain(`${t.config.publicUrl}/recipes/new/of/${pegId}`);

    // With no person, the member asks for a recipe of the family.
    await nora.mutate("recipe.ask", { personId: null, toAccountId: seanId, question: "" });
    expect(t.sent.at(-1)?.subject).toBe("Nora asks you for a family recipe");
    expect(t.sent.at(-1)?.text).toContain(`${t.config.publicUrl}/recipes/new\n`);

    // A member cannot ask themself, a person who is not on the tree or a visitor.
    const sent = t.sent.length;
    const ask = (input: object) => nora.mutate("recipe.ask", { question: "", ...input });
    expect((await ask({ personId: pegId, toAccountId: noraId })).status).toBe(400);
    expect((await ask({ personId: PEG, toAccountId: seanId })).status).toBe(404);
    expect((await ask({ personId: pegId, toAccountId: PEG })).status).toBe(404);
    expect(
      (
        await t
          .browser()
          .mutate("recipe.ask", { personId: null, toAccountId: seanId, question: "" })
      ).status,
    ).toBe(401);
    expect(t.sent).toHaveLength(sent);
  });
});

describe("recipes in the other parts of the site", () => {
  it("are in the search", async () => {
    const id = await write({ note: "Peg made this bread at the pier." });
    const find = async (text: string) => (await nora.query("search.find", { text })).data;
    expect((await find("bread")).recipes).toMatchObject([{ id, title: "Brown bread" }]);
    // An ingredient, a step and the note count.
    expect((await find("buttermilk")).recipes).toHaveLength(1);
    expect((await find("bake minutes")).recipes).toHaveLength(1);
    expect((await find("pier")).recipes).toMatchObject([
      { text: expect.stringContaining("at the pier") },
    ]);
    expect((await find("treacle")).recipes).toEqual([]);

    const photoId = (await addPhoto(nora, id)).json().id;
    await nora.mutate("album.setCaption", { photoId, caption: "The card of Peg" });
    expect((await find("card")).photos).toMatchObject([
      { id: photoId, to: `/recipes/${id}/photo/${photoId}`, from: "Brown bread" },
    ]);

    await nora.mutate("recipe.remove", { id });
    expect(await find("bread card")).toMatchObject({ recipes: [], photos: [] });
  });

  it("are in the removed things, where an admin puts one back or deletes it for ever", async () => {
    const id = await write();
    const photoId = (await addPhoto(nora, id)).json().id;
    await addRecording(nora, id);
    await nora.mutate("album.removePhoto", { photoId });
    const bin = async () => (await admin.query("bin.list")).data;
    expect(await bin()).toMatchObject({
      recipes: [],
      photos: [{ id: photoId, from: "Brown bread", home: "recipe" }],
    });

    await nora.mutate("recipe.remove", { id });
    // The removed photo of the removed recipe is not a line of its own.
    expect(await bin()).toMatchObject({ recipes: [{ id, title: "Brown bread" }], photos: [] });
    expect((await nora.mutate("bin.putBack", { kind: "recipe", id })).status).toBe(403);
    await admin.mutate("bin.putBack", { kind: "recipe", id });
    expect((await read(id)).title).toBe("Brown bread");

    await nora.mutate("recipe.remove", { id });
    expect((await files(`recipe/${id}`)).length).toBeGreaterThan(0);
    await admin.mutate("bin.deleteForEver", { kind: "recipe", id });
    expect(await files(`recipe/${id}`)).toEqual([]);
    expect((await nora.mutate("recipe.restore", { id })).status).toBe(404);
    expect((await bin()).recipes).toEqual([]);
  });

  it("are in the weekly email", async () => {
    await t.db.update(account).set({ createdAt: new Date("2026-01-01T10:00:00Z") });
    const id = await write();
    await sean.mutate("comment.add", { on: { recipeId: id }, body: "I use more soda." });
    const photoId = (await addPhoto(nora, id)).json().id;
    await sean.mutate("comment.add", { on: { photoId }, body: "Her hand." });

    // The next Sunday at 10:00 in the time of the server.
    const sunday = new Date();
    sunday.setUTCHours(10, 0, 0, 0);
    do {
      sunday.setUTCDate(sunday.getUTCDate() + 1);
    } while (sunday.getUTCDay() !== 0);
    expect(await sendDigest({ db: t.db, mailer: t.mailer, config: t.config }, sunday)).toBe(3);

    const all = t.sent.find((one) => one.to === "admin@example.com")?.text ?? "";
    expect(all).toContain("Nora added the recipe “Brown bread”:");
    expect(all).toContain(`${t.config.publicUrl}/recipes/${id}\n`);
    expect(all).toContain("Seán wrote 1 comment on the recipe “Brown bread”:");
    expect(all).toContain("Seán wrote 1 comment on a photo:");
    expect(all).toContain(`${t.config.publicUrl}/recipes/${id}/photo/${photoId}`);
  });

  it("are in the export", async () => {
    const id = await write({ personId: null });
    const storyId = (await nora.mutate("story.create", STORY)).data.id;
    await nora.mutate("recipe.addToStory", { recipeId: id, storyId });
    await addPhoto(nora, id);
    await addRecording(nora, id);
    await sean.mutate("comment.add", { on: { recipeId: id }, body: "I use more soda." });
    await write({ title: "Removed tart" }).then((removed) =>
      nora.mutate("recipe.remove", { id: removed }),
    );

    const response = await admin.request({ method: "GET", url: "/api/export" });
    expect(response.statusCode).toBe(200);
    const zip = await unzip(response.rawPayload);
    expect([...zip.keys()]).toEqual(
      expect.arrayContaining([
        "data/recipes.json",
        "recipes/Brown bread/recipe.txt",
        "recipes/Brown bread/001.webp",
        "recipes/Brown bread/recording-1.webm",
      ]),
    );
    expect([...zip.keys()].some((name) => name.includes("Removed"))).toBe(false);
    const text = zip.get("recipes/Brown bread/recipe.txt")?.toString() ?? "";
    expect(text).toContain("Makes: One loaf");
    expect(text).toContain("- 400 ml buttermilk");
    expect(text).toContain("3. Bake for 45 minutes.");
    expect(JSON.parse(zip.get("data/recipes.json")?.toString() ?? "")).toMatchObject([
      {
        title: "Brown bread",
        makes: "One loaf",
        ingredients: FIELDS.ingredients,
        steps: FIELDS.steps,
        stories: [storyId],
        writtenBy: "Nora",
        photos: [{ file: "recipes/Brown bread/001.webp" }],
        recordings: [{ name: "Peg says how", file: "recipes/Brown bread/recording-1.webm" }],
        comments: [{ text: "I use more soda.", writtenBy: "Seán" }],
      },
    ]);
  });
});
