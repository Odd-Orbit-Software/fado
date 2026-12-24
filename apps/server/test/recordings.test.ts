import { readdir } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { detectAudioType } from "../src/features/media/audio-type.ts";
import { rangeOf } from "../src/features/media/recording.ts";
import { startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let nora: Browser;
let admin: Browser;
let storyId: string;

/** The first bytes of a WebM file, then 2,000 bytes. The site does not decode a recording. */
const WEBM = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]);

beforeEach(async () => {
  t = await startTestApp();
  await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
  admin = t.browser();
  await admin.signInAs(
    (await t.addAccount({ email: "admin@example.com", name: "Áine", role: "admin" })).id,
  );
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

const send = (browser: Browser, body: Buffer, name = "Peg tells the story", id = storyId) =>
  browser.request({
    method: "POST",
    url: `/api/media/story/${id}/recordings?name=${encodeURIComponent(name)}`,
    body,
    type: "application/octet-stream",
  });
const recordings = async () => (await nora.query("story.get", { id: storyId })).data.recordings;

describe("the type of a sound file", () => {
  it("comes from the first bytes", () => {
    const bytes = (text: string) => Buffer.from(text, "latin1");
    expect(detectAudioType(WEBM)?.mime).toBe("audio/webm");
    expect(detectAudioType(bytes("OggS\0\0"))?.mime).toBe("audio/ogg");
    expect(detectAudioType(bytes("RIFF\0\0\0\0WAVEfmt "))?.mime).toBe("audio/wav");
    expect(detectAudioType(bytes("\0\0\0\x1cftypM4A \0\0"))?.mime).toBe("audio/mp4");
    expect(detectAudioType(bytes("ID3\x03\0"))?.mime).toBe("audio/mpeg");
    expect(detectAudioType(Buffer.from([0xff, 0xfb, 0x90]))?.mime).toBe("audio/mpeg");
    // A picture and a text are not a recording.
    expect(detectAudioType(bytes("\0\0\0\x1cftypheic\0\0"))).toBeNull();
    expect(detectAudioType(bytes("Hello, this is text."))).toBeNull();
  });

  it("gives the part of a file that a browser asks for", () => {
    expect(rangeOf("bytes=0-99", 1000)).toEqual({ start: 0, end: 99 });
    expect(rangeOf("bytes=900-", 1000)).toEqual({ start: 900, end: 999 });
    expect(rangeOf("bytes=-100", 1000)).toEqual({ start: 900, end: 999 });
    expect(rangeOf("bytes=0-5000", 1000)).toEqual({ start: 0, end: 999 });
    expect(rangeOf("bytes=1000-", 1000)).toBeNull();
    expect(rangeOf("lines=1-2", 1000)).toBeNull();
    expect(rangeOf(undefined, 1000)).toBeNull();
  });
});

describe("the recordings of a story", () => {
  it("keeps a recording with its story, and gives it to a member whole or in parts", async () => {
    const sent = await send(nora, WEBM);
    expect(sent.statusCode).toBe(200);
    const { id, url } = sent.json();
    expect(await recordings()).toMatchObject([
      { id, name: "Peg tells the story", addedByName: "Nora", url },
    ]);

    const whole = await nora.request({ method: "GET", url });
    expect(whole.statusCode).toBe(200);
    expect(whole.headers["content-type"]).toBe("audio/webm");
    expect(whole.headers["accept-ranges"]).toBe("bytes");
    expect(whole.rawPayload.equals(WEBM)).toBe(true);

    const part = await nora.request({ method: "GET", url, headers: { range: "bytes=4-13" } });
    expect(part.statusCode).toBe(206);
    expect(part.headers["content-range"]).toBe(`bytes 4-13/${WEBM.length}`);
    expect(part.rawPayload.equals(WEBM.subarray(4, 14))).toBe(true);
    const wrong = await nora.request({ method: "GET", url, headers: { range: "bytes=9999-" } });
    expect(wrong.statusCode).toBe(416);

    // A visitor gets nothing.
    expect((await t.browser().request({ method: "GET", url })).statusCode).toBe(401);
  });

  it("refuses a file that is not sound, a recording with no name, a visitor and a removed story", async () => {
    expect((await send(nora, Buffer.from("Dear family"))).statusCode).toBe(415);
    expect((await send(nora, WEBM, "   ")).statusCode).toBe(400);
    expect((await send(t.browser(), WEBM)).statusCode).toBe(401);
    await nora.mutate("story.remove", { id: storyId });
    expect((await send(nora, WEBM)).statusCode).toBe(404);
  });

  it("removes a recording, puts it back, and an admin deletes it for ever", async () => {
    const { id, url } = (await send(nora, WEBM)).json();
    await nora.mutate("story.removeRecording", { id });
    expect(await recordings()).toEqual([]);
    expect((await nora.request({ method: "GET", url })).statusCode).toBe(404);
    expect((await admin.query("bin.list")).data.recordings).toMatchObject([
      { id, name: "Peg tells the story", from: "The hay shed" },
    ]);

    await nora.mutate("story.restoreRecording", { id });
    expect(await recordings()).toHaveLength(1);
    expect((await nora.mutate("story.restoreRecording", { id })).status).toBe(404);

    await nora.mutate("story.removeRecording", { id });
    await admin.mutate("bin.deleteForEver", { kind: "recording", id });
    expect(await readdir(path.join(t.mediaDir, "story", storyId))).toEqual([]);
    expect((await admin.query("bin.list")).data.recordings).toEqual([]);
  });
});
