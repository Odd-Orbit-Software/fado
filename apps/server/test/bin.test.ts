import { readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let admin: Browser;
let nora: Browser;

beforeEach(async () => {
  t = await startTestApp();
  await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
  admin = t.browser();
  await admin.signInAs(
    (await t.addAccount({ email: "admin@example.com", name: "Áine", role: "admin" })).id,
  );
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
});
afterEach(() => t.close());

const picture = (background: string) =>
  sharp({ create: { width: 300, height: 200, channels: 3, background } })
    .jpeg()
    .toBuffer();
const upload = async (url: string, background = "#786040") =>
  (
    await nora.request({
      method: "POST",
      url,
      body: await picture(background),
      type: "application/octet-stream",
    })
  ).json().id as string;
const files = (folder: string) => readdir(path.join(t.mediaDir, folder)).catch(() => []);
const bin = async () => (await admin.query("bin.list")).data;

describe("the removed things", () => {
  it("lists what the members removed, for an admin only", async () => {
    const albumId = (await nora.mutate("album.create", { name: "Dingle", date: "1978" })).data.id;
    const keptId = (await nora.mutate("album.create", { name: "Kept", date: null })).data.id;
    await upload(`/api/media/album/${albumId}/photos`);
    const photoId = await upload(`/api/media/album/${keptId}/photos`);
    await nora.mutate("album.setCaption", { photoId, caption: "The pier" });
    await nora.mutate("album.removePhoto", { photoId });
    await nora.mutate("album.remove", { id: albumId });
    const storyId = (
      await nora.mutate("story.create", {
        title: "The hay shed",
        date: "1976",
        body: "Smoke.",
        mentions: [],
        alsoPeople: [],
        ignoredNames: [],
      })
    ).data.id;
    await nora.mutate("story.remove", { id: storyId });
    const eventId = (
      await nora.mutate("event.create", {
        title: "Dinner",
        date: "2030-01-05",
        time: null,
        place: "",
        details: "",
        tell: false,
      })
    ).data.id;
    await nora.mutate("event.remove", { id: eventId, tell: false });

    expect((await nora.query("bin.list")).status).toBe(403);
    expect(await bin()).toMatchObject({
      albums: [{ id: albumId, name: "Dingle", photos: 1 }],
      // The photo of the removed album is not a line of its own.
      photos: [{ id: photoId, caption: "The pier", from: "Kept", home: "album" }],
      stories: [{ id: storyId, title: "The hay shed" }],
      events: [{ id: eventId, title: "Dinner" }],
    });

    // Only an admin gets the picture of a removed photo.
    const url = `/api/media/photo/${photoId}/small?removed=1`;
    expect((await admin.request({ method: "GET", url })).statusCode).toBe(200);
    expect((await admin.request({ method: "GET", url })).headers["cache-control"]).toContain(
      "no-store",
    );
    expect((await nora.request({ method: "GET", url })).statusCode).toBe(404);
  });

  it("puts a removed thing back", async () => {
    const albumId = (await nora.mutate("album.create", { name: "Dingle", date: null })).data.id;
    const photoId = await upload(`/api/media/album/${albumId}/photos`);
    await nora.mutate("album.removePhoto", { photoId });
    await nora.mutate("album.remove", { id: albumId });

    expect((await nora.mutate("bin.putBack", { kind: "album", id: albumId })).status).toBe(403);
    await admin.mutate("bin.putBack", { kind: "album", id: albumId });
    // The album is back with no photo. Its removed photo is now a line of its own.
    expect((await nora.query("album.get", { id: albumId })).data.photos).toEqual([]);
    expect(await bin()).toMatchObject({ albums: [], photos: [{ id: photoId }] });
    await admin.mutate("bin.putBack", { kind: "photo", id: photoId });
    expect((await nora.query("album.get", { id: albumId })).data.photos).toHaveLength(1);
    expect((await admin.mutate("bin.putBack", { kind: "photo", id: photoId })).status).toBe(404);
  });

  it("deletes a removed thing for ever, with its files", async () => {
    const albumId = (await nora.mutate("album.create", { name: "Dingle", date: null })).data.id;
    const first = await upload(`/api/media/album/${albumId}/photos`);
    const twin = await upload(`/api/media/album/${albumId}/photos`);
    const other = await upload(`/api/media/album/${albumId}/photos`, "#204060");
    expect(await files(`album/${albumId}`)).toHaveLength(4);

    // A thing that is on the site cannot go this way.
    expect((await admin.mutate("bin.deleteForEver", { kind: "photo", id: first })).status).toBe(
      404,
    );
    await nora.mutate("album.removePhoto", { photoId: first });
    expect((await nora.mutate("bin.deleteForEver", { kind: "photo", id: first })).status).toBe(403);

    // The second photo has the same contents, so the files stay.
    await admin.mutate("bin.deleteForEver", { kind: "photo", id: first });
    expect(await files(`album/${albumId}`)).toHaveLength(4);
    expect(
      (await nora.request({ method: "GET", url: `/api/media/photo/${twin}/small` })).statusCode,
    ).toBe(200);
    await nora.mutate("album.removePhoto", { photoId: other });
    await admin.mutate("bin.deleteForEver", { kind: "photo", id: other });
    expect(await files(`album/${albumId}`)).toHaveLength(2);

    await nora.mutate("album.remove", { id: albumId });
    await admin.mutate("bin.deleteForEver", { kind: "album", id: albumId });
    expect(await files(`album/${albumId}`)).toEqual([]);
    expect((await admin.mutate("album.restore", { id: albumId })).status).toBe(404);

    const storyId = (
      await nora.mutate("story.create", {
        title: "The hay shed",
        date: "1976",
        body: "Smoke.",
        mentions: [],
        alsoPeople: [],
        ignoredNames: [],
      })
    ).data.id;
    await upload(`/api/media/story/${storyId}/photos`);
    await nora.mutate("story.remove", { id: storyId });
    await admin.mutate("bin.deleteForEver", { kind: "story", id: storyId });
    expect(await files(`story/${storyId}`)).toEqual([]);
    expect(await bin()).toEqual({
      albums: [],
      photos: [],
      stories: [],
      recipes: [],
      events: [],
      recordings: [],
    });
  });
});
