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
});
