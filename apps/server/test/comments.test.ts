import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let nora: Browser;
let sean: Browser;
let admin: Browser;
let photoId: string;
let albumId: string;
let storyId: string;

beforeEach(async () => {
  t = await startTestApp();
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
  sean = t.browser();
  await sean.signInAs((await t.addAccount({ email: "sean@example.com", name: "Seán" })).id);
  admin = t.browser();
  await admin.signInAs(
    (await t.addAccount({ email: "admin@example.com", name: "Áine", role: "admin" })).id,
  );
  albumId = (await nora.mutate("album.create", { name: "Dingle", date: null })).data.id;
  photoId = (
    await nora.request({
      method: "POST",
      url: `/api/media/album/${albumId}/photos`,
      body: await sharp({ create: { width: 30, height: 20, channels: 3, background: "#777" } })
        .jpeg()
        .toBuffer(),
      type: "application/octet-stream",
    })
  ).json().id;
  storyId = (
    await nora.mutate("story.create", {
      title: "The hay shed",
      date: "1976",
      body: "Smoke.",
      mentions: [],
      alsoPeople: [],
      ignoredNames: [],
    })
  ).data.id;
});
afterEach(() => t.close());

const list = async (browser: Browser, on: object) => (await browser.query("comment.list", on)).data;

describe("comments", () => {
  it("are on a photo or on a story, the oldest first, with the name of the member", async () => {
    await sean.mutate("comment.add", { on: { photoId }, body: "  That is the old pier.  " });
    await nora.mutate("comment.add", { on: { photoId }, body: "Yes, before the storm." });
    await sean.mutate("comment.add", { on: { storyId }, body: "I was there." });

    expect(await list(nora, { photoId })).toMatchObject([
      { body: "That is the old pier.", byName: "Seán", canRemove: false },
      { body: "Yes, before the storm.", byName: "Nora", canRemove: true },
    ]);
    expect(await list(sean, { storyId })).toMatchObject([
      { body: "I was there.", canRemove: true },
    ]);
    // An admin can remove each comment.
    expect(
      (await list(admin, { photoId })).map((one: { canRemove: boolean }) => one.canRemove),
    ).toEqual([true, true]);
  });

  it("refuse an empty comment, a long comment, a removed photo and a visitor", async () => {
    const empty = await nora.mutate("comment.add", { on: { photoId }, body: "   " });
    expect(empty.status).toBe(400);
    expect(empty.message).toContain("Type a comment.");
    expect(
      (await nora.mutate("comment.add", { on: { photoId }, body: "a".repeat(2001) })).status,
    ).toBe(400);
    expect((await t.browser().mutate("comment.add", { on: { photoId }, body: "Hi" })).status).toBe(
      401,
    );
    expect((await t.browser().query("comment.list", { photoId })).status).toBe(401);
    await nora.mutate("album.remove", { id: albumId });
    expect((await nora.mutate("comment.add", { on: { photoId }, body: "Hi" })).status).toBe(404);
    await nora.mutate("story.remove", { id: storyId });
    expect((await nora.mutate("comment.add", { on: { storyId }, body: "Hi" })).status).toBe(404);
  });

  it("go when the member who wrote one removes it, or an admin", async () => {
    const first = (await sean.mutate("comment.add", { on: { storyId }, body: "One." })).data.id;
    const second = (await sean.mutate("comment.add", { on: { storyId }, body: "Two." })).data.id;
    expect((await nora.mutate("comment.remove", { id: first })).status).toBe(403);
    await sean.mutate("comment.remove", { id: first });
    await admin.mutate("comment.remove", { id: second });
    expect(await list(nora, { storyId })).toEqual([]);
    expect((await sean.mutate("comment.remove", { id: first })).status).toBe(404);
  });
});
