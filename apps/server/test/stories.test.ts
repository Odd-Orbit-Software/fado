import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { startTestApp, type TestApp } from "./harness.ts";

let t: TestApp;
let nora: ReturnType<TestApp["browser"]>;
let sean: ReturnType<TestApp["browser"]>;

const PEG = "00000000-0000-4000-8000-000000000001";
const MICK = "00000000-0000-4000-8000-000000000002";
const ROSE = "00000000-0000-4000-8000-000000000003";

const FIELDS = {
  title: "The summer the hay shed burned",
  date: "1976-08",
  body: "Mick lit the lamp.\n\nPeg saw the smoke from the bog.",
  mentions: [
    { name: "Peg", personId: PEG },
    { name: "Mick", personId: MICK },
  ],
  alsoPeople: [ROSE],
  ignoredNames: ["May"],
};

beforeEach(async () => {
  t = await startTestApp();
  await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
  sean = t.browser();
  await sean.signInAs((await t.addAccount({ email: "sean@example.com", name: "Seán" })).id);
});
afterEach(() => t.close());

async function write(fields: Record<string, unknown> = {}) {
  const created = await nora.mutate("story.create", { ...FIELDS, ...fields });
  expect(created.message).toBeUndefined();
  return created.data.id as string;
}
const read = async (id: string) => (await nora.query("story.get", { id })).data;

describe("stories", () => {
  it("writes a story that each member reads", async () => {
    const id = await write();
    expect(await (async () => (await sean.query("story.get", { id })).data)()).toMatchObject({
      ...FIELDS,
      createdByName: "Nora",
      // Nora has no person on the tree in this test.
      createdByPersonId: null,
      updatedByName: "Nora",
      isChanged: false,
      versions: [],
    });
    expect((await t.browser().query("story.get", { id })).status).toBe(401);
    expect((await t.browser().query("story.list")).status).toBe(401);
  });

  it("lists each story with the start of its text and its people", async () => {
    const id = await write();
    expect((await sean.query("story.list")).data).toMatchObject([
      {
        id,
        title: FIELDS.title,
        date: "1976-08",
        excerpt: "Mick lit the lamp. Peg saw the smoke from the bog.",
        people: [MICK, PEG, ROSE],
        createdByName: "Nora",
      },
    ]);
  });

  it("needs a title, a text and a date that exists", async () => {
    expect((await nora.mutate("story.create", { ...FIELDS, title: " " })).status).toBe(400);
    expect((await nora.mutate("story.create", { ...FIELDS, body: "" })).status).toBe(400);
    expect((await nora.mutate("story.create", { ...FIELDS, date: "1976-02-30" })).status).toBe(400);
    expect((await nora.mutate("story.create", { ...FIELDS, date: null })).message).toBeUndefined();
  });

  it("keeps the story as it was when a member changes it", async () => {
    const id = await write();
    const changed = {
      ...FIELDS,
      title: "The fire",
      body: "It burned.",
      mentions: [],
      alsoPeople: [],
    };
    expect((await sean.mutate("story.update", { id, ...changed })).message).toBeUndefined();

    const now = await read(id);
    expect(now).toMatchObject({
      title: "The fire",
      body: "It burned.",
      createdByName: "Nora",
      updatedByName: "Seán",
      isChanged: true,
    });
    expect(now.versions).toMatchObject([{ title: FIELDS.title, writtenByName: "Nora" }]);
  });

  it("puts an earlier version back, and keeps the newer version too", async () => {
    const id = await write();
    await sean.mutate("story.update", { id, ...FIELDS, title: "The fire", body: "It burned." });
    const [first] = (await read(id)).versions;
    expect(
      (await nora.mutate("story.putBack", { id, versionId: first.id })).message,
    ).toBeUndefined();

    const now = await read(id);
    expect(now).toMatchObject({ ...FIELDS, updatedByName: "Nora" });
    expect(now.versions).toMatchObject([
      { title: "The fire", writtenByName: "Seán" },
      { title: FIELDS.title, writtenByName: "Nora" },
    ]);
  });

  it("does not put back a version of a different story", async () => {
    const id = await write();
    const other = await write({ title: "Other" });
    await nora.mutate("story.update", { id: other, ...FIELDS, title: "Other, changed" });
    const [version] = (await read(other)).versions;
    expect((await nora.mutate("story.putBack", { id, versionId: version.id })).status).toBe(404);
  });

  it("removes a story and puts it back", async () => {
    const id = await write();
    await sean.mutate("story.remove", { id });
    expect((await nora.query("story.list")).data).toEqual([]);
    expect((await nora.query("story.get", { id })).status).toBe(404);
    expect((await nora.mutate("story.update", { id, ...FIELDS })).status).toBe(404);

    await nora.mutate("story.restore", { id });
    expect((await nora.query("story.list")).data).toHaveLength(1);
  });

  describe("the photos of a story", () => {
    const picture = () =>
      sharp({ create: { width: 300, height: 200, channels: 3, background: "#786040" } })
        .jpeg()
        .toBuffer();
    const upload = async (browser: typeof nora, storyId: string) =>
      browser.request({
        method: "POST",
        url: `/api/media/story/${storyId}/photos`,
        body: await picture(),
        type: "application/octet-stream",
      });

    it("adds photos to a story, in the order of the uploads", async () => {
      const id = await write();
      expect((await read(id)).photos).toEqual([]);
      const first = (await upload(nora, id)).json().id;
      const second = (await upload(sean, id)).json().id;
      const { photos } = await read(id);
      expect(photos.map((one: { id: string }) => one.id)).toEqual([first, second]);
      expect(photos[1]).toMatchObject({ width: 300, height: 200, addedByName: "Seán" });

      const shown = await nora.request({ method: "GET", url: photos[0].fullUrl });
      expect(shown.headers["content-type"]).toBe("image/webp");
      // The photos of a story are not in the list of albums.
      expect((await nora.query("album.list")).data).toEqual([]);
    });

    it("keeps the photos when a member changes the text", async () => {
      const id = await write();
      await upload(nora, id);
      await sean.mutate("story.update", { id, ...FIELDS, body: "Mick lit the lamp." });
      expect((await read(id)).photos).toHaveLength(1);
    });

    it("sets a caption, removes a photo and puts it back", async () => {
      const id = await write();
      const photoId = (await upload(nora, id)).json().id;
      await nora.mutate("album.setCaption", { photoId, caption: "The shed in 1975" });
      expect((await read(id)).photos[0].caption).toBe("The shed in 1975");
      await nora.mutate("album.removePhoto", { photoId });
      expect((await read(id)).photos).toEqual([]);
      await nora.mutate("album.restorePhoto", { photoId });
      expect((await read(id)).photos).toHaveLength(1);
    });

    it("gives no photo of a story to a visitor, and none of a removed story", async () => {
      const id = await write();
      const { fullUrl } = (await upload(nora, id)).json();
      expect((await t.browser().request({ method: "GET", url: fullUrl })).statusCode).toBe(401);
      expect((await upload(t.browser(), id)).statusCode).toBe(401);
      await nora.mutate("story.remove", { id });
      expect((await nora.request({ method: "GET", url: fullUrl })).statusCode).toBe(404);
      expect((await upload(nora, id)).statusCode).toBe(404);
    });
  });
});

describe("story.ask", () => {
  it("sends a member an email with a link to the form for the story", async () => {
    const pegId = (
      await nora.mutate("tree.addPerson", {
        fields: {
          givenName: "Peg",
          familyName: "Daly",
          birthFamilyName: null,
          knownAs: null,
          sex: null,
          birthDate: "1937",
          birthPlace: null,
          deathDate: null,
          deathPlace: null,
          isLiving: true,
        },
      })
    ).data.id;
    const seanId = (await nora.query("family.members")).data.find(
      (one: { name: string }) => one.name === "Seán",
    ).id;

    const asked = await nora.mutate("story.ask", {
      personId: pegId,
      toAccountId: seanId,
      year: 1958,
      question: "  What happened at the regatta?\n\nWho rowed?  ",
    });
    expect(asked.data).toEqual({ sent: true, toName: "Seán" });
    const mail = t.sent.at(-1);
    expect(mail?.to).toBe("sean@example.com");
    expect(mail?.subject).toBe("Nora asks you for a story of Peg Daly");
    expect(mail?.text).toContain("Nora asks if you know a story of Peg Daly from 1958.");
    expect(mail?.text).toContain("What happened at the regatta?\n\nWho rowed?");
    expect(mail?.text).toContain(`${t.config.publicUrl}/stories/new/with/${pegId}/1958`);

    // With no year and no question, the email is shorter.
    await nora.mutate("story.ask", {
      personId: pegId,
      toAccountId: seanId,
      year: null,
      question: "",
    });
    expect(t.sent.at(-1)?.text).toContain("a story of Peg Daly.");
    expect(t.sent.at(-1)?.text).not.toContain("Nora wrote:");
    expect(t.sent.at(-1)?.text).toContain(`/stories/new/with/${pegId}\n`);

    // A member cannot ask themself, a person who is not on the tree or a visitor.
    const noraId = (await nora.query("auth.me")).data.id;
    const sent = t.sent.length;
    expect(
      (
        await nora.mutate("story.ask", {
          personId: pegId,
          toAccountId: noraId,
          year: null,
          question: "",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await nora.mutate("story.ask", {
          personId: PEG,
          toAccountId: seanId,
          year: null,
          question: "",
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await t
          .browser()
          .mutate("story.ask", { personId: pegId, toAccountId: seanId, year: null, question: "" })
      ).status,
    ).toBe(401);
    expect(t.sent).toHaveLength(sent);
  });
});
