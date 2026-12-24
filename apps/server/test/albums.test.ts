import { readFileSync } from "node:fs";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { normalizeSharePassword } from "../src/security/share-password.ts";
import { PUBLIC_URL, startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let nora: Browser;

const picture = (width = 300, height = 200, colour = { r: 120, g: 90, b: 60 }) =>
  sharp({ create: { width, height, channels: 3, background: colour } })
    .withExif({ IFD0: { Copyright: "A private fact" } })
    .jpeg()
    .toBuffer();

beforeEach(async () => {
  t = await startTestApp();
  await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
});
afterEach(() => t.close());

async function newAlbum(name = "Summer in Dingle", date: string | null = "1978") {
  const created = await nora.mutate("album.create", { name, date });
  expect(created.message).toBeUndefined();
  return created.data.id as string;
}

const upload = (browser: Browser, albumId: string, body: Buffer) =>
  browser.request({
    method: "POST",
    url: `/api/media/album/${albumId}/photos`,
    body,
    type: "application/octet-stream",
  });

/** Adds a photo and returns its id. */
async function addPhoto(albumId: string, body?: Buffer) {
  const response = await upload(nora, albumId, body ?? (await picture()));
  expect(response.statusCode).toBe(200);
  return response.json().id as string;
}

const album = async (id: string) => (await nora.query("album.get", { id })).data;
const get = (browser: Browser, url: string) => browser.request({ method: "GET", url });

describe("albums", () => {
  it("makes an album that each member sees", async () => {
    const id = await newAlbum();
    const una = t.browser();
    await una.signInAs((await t.addAccount({ email: "una@example.com", name: "Una" })).id);
    const list = (await una.query("album.list")).data;
    expect(list).toMatchObject([
      {
        id,
        name: "Summer in Dingle",
        date: "1978",
        photoCount: 0,
        isShared: false,
        createdByName: "Nora",
      },
    ]);
    expect((await t.browser().query("album.list")).status).toBe(401);
  });

  it("needs a name, and a date that exists", async () => {
    expect((await nora.mutate("album.create", { name: "  ", date: null })).status).toBe(400);
    expect((await nora.mutate("album.create", { name: "A", date: "1978-02-31" })).status).toBe(400);
  });

  it("changes the name and the date", async () => {
    const id = await newAlbum();
    await nora.mutate("album.update", { id, name: "Dingle", date: "1978-07" });
    expect(await album(id)).toMatchObject({ name: "Dingle", date: "1978-07" });
  });

  it("removes an album and puts it back", async () => {
    const id = await newAlbum();
    const photoId = await addPhoto(id);
    await nora.mutate("album.remove", { id });
    expect((await nora.query("album.list")).data).toEqual([]);
    expect((await nora.query("album.get", { id })).status).toBe(404);
    expect((await get(nora, `/api/media/photo/${photoId}/small`)).statusCode).toBe(404);

    await nora.mutate("album.restore", { id });
    expect((await album(id)).photos).toHaveLength(1);
  });

  it("lists the album with the newest photo first", async () => {
    const older = await newAlbum("Older");
    const newer = await newAlbum("Newer");
    expect((await nora.query("album.list")).data.map((one: { id: string }) => one.id)).toEqual([
      newer,
      older,
    ]);
    await addPhoto(older);
    expect((await nora.query("album.list")).data[0].id).toBe(older);
  });
});

describe("photos", () => {
  it("stores a photo in two sizes, with no facts from the camera", async () => {
    const id = await newAlbum();
    await addPhoto(id, await picture(4000, 3000));
    const [photo] = (await album(id)).photos;
    expect(photo).toMatchObject({ width: 2400, height: 1800, caption: null, addedByName: "Nora" });

    const full = await get(nora, photo.fullUrl);
    expect(full.headers["content-type"]).toBe("image/webp");
    expect(full.headers["cache-control"]).toContain("private");
    const facts = await sharp(full.rawPayload).metadata();
    expect(facts).toMatchObject({ width: 2400, height: 1800 });
    expect(facts.exif).toBeUndefined();
    expect((await sharp((await get(nora, photo.smallUrl)).rawPayload).metadata()).width).toBe(640);
  });

  it("reads a HEIC photo from an iPhone", async () => {
    const id = await newAlbum();
    await addPhoto(id, readFileSync(new URL("./files/sample.heic", import.meta.url)));
    const [photo] = (await album(id)).photos;
    expect(photo).toMatchObject({ width: 64, height: 48 });
    const facts = await sharp((await get(nora, photo.fullUrl)).rawPayload).metadata();
    expect(facts).toMatchObject({ format: "webp", width: 64, height: 48 });
  });

  it("keeps the order of the uploads, and shows the first three in the list", async () => {
    const id = await newAlbum();
    const ids = [];
    for (const side of [100, 110, 120, 130]) {
      ids.push(await addPhoto(id, await picture(side, side)));
    }
    expect((await album(id)).photos.map((one: { id: string }) => one.id)).toEqual(ids);
    const [listed] = (await nora.query("album.list")).data;
    expect(listed.photoCount).toBe(4);
    expect(listed.photos.map((one: { id: string }) => one.id)).toEqual(ids.slice(0, 3));

    await nora.mutate("album.setCover", { id, photoId: ids[3] });
    const [withCover] = (await nora.query("album.list")).data;
    expect(withCover.photos.map((one: { id: string }) => one.id)).toEqual([ids[3], ids[0], ids[1]]);
  });

  it("refuses a file that is not a photo, a visitor and an album that does not exist", async () => {
    const id = await newAlbum();
    const pdf = Buffer.from("%PDF-1.4\n%%EOF\n");
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
    );
    expect((await upload(nora, id, pdf)).statusCode).toBe(415);
    expect((await upload(nora, id, svg)).statusCode).toBe(415);
    expect((await upload(t.browser(), id, await picture())).statusCode).toBe(401);
    const noAlbum = "00000000-0000-4000-8000-000000000000";
    expect((await upload(nora, noAlbum, await picture())).statusCode).toBe(404);
    expect((await album(id)).photos).toEqual([]);
  });

  it("sets and removes a caption", async () => {
    const id = await newAlbum();
    const photoId = await addPhoto(id);
    await nora.mutate("album.setCaption", { photoId, caption: "  Peg on the pier  " });
    expect((await album(id)).photos[0].caption).toBe("Peg on the pier");
    await nora.mutate("album.setCaption", { photoId, caption: "" });
    expect((await album(id)).photos[0].caption).toBeNull();
  });

  it("removes a photo and puts it back", async () => {
    const id = await newAlbum();
    const photoId = await addPhoto(id);
    await nora.mutate("album.removePhoto", { photoId });
    expect((await album(id)).photos).toEqual([]);
    expect((await get(nora, `/api/media/photo/${photoId}/full`)).statusCode).toBe(404);
    await nora.mutate("album.restorePhoto", { photoId });
    expect((await album(id)).photos).toHaveLength(1);
    expect((await get(nora, `/api/media/photo/${photoId}/full`)).statusCode).toBe(200);
  });

  it("says which people are in a photo, and lists the photos of a person", async () => {
    const PEG = "00000000-0000-4000-8000-000000000001";
    const MICK = "00000000-0000-4000-8000-000000000002";
    const id = await newAlbum();
    const first = await addPhoto(id);
    const second = await addPhoto(id);
    await nora.mutate("album.setPhotoPeople", { photoId: first, people: [PEG, MICK, PEG] });
    await nora.mutate("album.setPhotoPeople", { photoId: second, people: [PEG] });
    expect((await album(id)).photos.map((one: { people: string[] }) => one.people)).toEqual([
      [PEG, MICK],
      [PEG],
    ]);

    const ofPeg = (await nora.query("album.ofPerson", { personId: PEG })).data;
    expect(ofPeg.map((one: { id: string }) => one.id)).toEqual([second, first]);
    expect(ofPeg[0]).toMatchObject({
      to: `/photos/${id}/photo/${second}`,
      from: "Summer in Dingle",
    });

    // A new list replaces the list. A removed photo and a removed album are not photos of a person.
    await nora.mutate("album.setPhotoPeople", { photoId: first, people: [MICK] });
    expect((await album(id)).photos[0].people).toEqual([MICK]);
    await nora.mutate("album.removePhoto", { photoId: second });
    expect((await nora.query("album.ofPerson", { personId: PEG })).data).toEqual([]);
    await nora.mutate("album.remove", { id });
    expect((await nora.query("album.ofPerson", { personId: MICK })).data).toEqual([]);
    expect((await t.browser().query("album.ofPerson", { personId: MICK })).status).toBe(401);
  });

  it("does not tell a guest who is in a photo", async () => {
    const id = await newAlbum();
    const photoId = await addPhoto(id);
    await nora.mutate("album.setPhotoPeople", {
      photoId,
      people: ["00000000-0000-4000-8000-000000000001"],
    });
    const { link, password } = (await nora.mutate("album.share", { id })).data;
    const token = link.split("/").at(-1);
    const guest = t.browser();
    await guest.mutate("shared.open", { token, password });
    const shown = (await guest.query("shared.get", { token })).data;
    expect(shown.album.photos).toHaveLength(1);
    expect(shown.album.photos[0].people).toBeUndefined();
  });

  it("gives no photo to a visitor", async () => {
    const photoId = await addPhoto(await newAlbum());
    expect((await get(t.browser(), `/api/media/photo/${photoId}/small`)).statusCode).toBe(401);
  });
});

describe("an album shared with guests", () => {
  let albumId: string;
  let photoId: string;
  let token: string;
  let password: string;

  beforeEach(async () => {
    albumId = await newAlbum();
    photoId = await addPhoto(albumId);
    await nora.mutate("album.setCaption", { photoId, caption: "The pier" });
    const share = (await nora.mutate("album.share", { id: albumId })).data;
    password = share.password;
    expect(share.link.startsWith(`${PUBLIC_URL}/shared/`)).toBe(true);
    token = share.link.slice(share.link.lastIndexOf("/") + 1);
  });

  it("makes a link and a password of three words that each member can read again", async () => {
    expect(password).toMatch(/^[a-z]+-[a-z]+-[a-z]+$/);
    expect((await album(albumId)).share).toEqual({
      link: `${PUBLIC_URL}/shared/${token}`,
      password,
    });
    // To share again changes nothing.
    expect((await nora.mutate("album.share", { id: albumId })).data.password).toBe(password);
    expect((await nora.query("album.list")).data[0].isShared).toBe(true);
  });

  it("shows only the name of the family before the password", async () => {
    const guest = t.browser();
    const before = (await guest.query("shared.get", { token })).data;
    expect(before).toEqual({ familyName: "The Test Family", album: null });
    expect((await get(guest, `/api/media/photo/${photoId}/small`)).statusCode).toBe(401);
  });

  it("opens the album for a guest with the correct password", async () => {
    const guest = t.browser();
    const wrong = await guest.mutate("shared.open", { token, password: "apple-apple-apple-x" });
    expect(wrong.status).toBe(403);
    expect((await guest.query("shared.get", { token })).data.album).toBeNull();

    // A guest can type capitals and spaces.
    const typed = ` ${password.replaceAll("-", "  ").toUpperCase()} `;
    expect((await guest.mutate("shared.open", { token, password: typed })).message).toBeUndefined();
    const { album: open } = (await guest.query("shared.get", { token })).data;
    expect(open).toMatchObject({ name: "Summer in Dingle", date: "1978" });
    expect(open.photos).toMatchObject([{ id: photoId, caption: "The pier" }]);
    // A guest does not get the names of the members.
    expect(open.photos[0].addedByName).toBeUndefined();
    expect((await get(guest, open.photos[0].fullUrl)).statusCode).toBe(200);
  });

  it("gives a guest nothing but the shared album", async () => {
    const guest = t.browser();
    await guest.mutate("shared.open", { token, password });
    const other = await addPhoto(await newAlbum("Private"));
    expect((await get(guest, `/api/media/photo/${other}/small`)).statusCode).toBe(401);
    expect((await guest.query("album.list")).status).toBe(401);
    expect((await guest.query("tree.get")).status).toBe(401);
    expect((await guest.query("album.get", { id: albumId })).status).toBe(401);
  });

  it("lets one guest open two albums", async () => {
    const second = await newAlbum("Second");
    const secondPhoto = await addPhoto(second);
    const share = (await nora.mutate("album.share", { id: second })).data;
    const guest = t.browser();
    await guest.mutate("shared.open", { token, password });
    await guest.mutate("shared.open", {
      token: share.link.slice(share.link.lastIndexOf("/") + 1),
      password: share.password,
    });
    expect((await get(guest, `/api/media/photo/${photoId}/small`)).statusCode).toBe(200);
    expect((await get(guest, `/api/media/photo/${secondPhoto}/small`)).statusCode).toBe(200);
  });

  it("closes the album for guests after a new password", async () => {
    const guest = t.browser();
    await guest.mutate("shared.open", { token, password });
    const changed = (await nora.mutate("album.newPassword", { id: albumId })).data;
    expect(changed.link).toBe(`${PUBLIC_URL}/shared/${token}`);
    expect(changed.password).not.toBe(password);
    expect((await guest.query("shared.get", { token })).data.album).toBeNull();
    expect((await get(guest, `/api/media/photo/${photoId}/small`)).statusCode).toBe(401);
    expect((await guest.mutate("shared.open", { token, password })).status).toBe(403);
  });

  it("stops the sharing, and the old link never works again", async () => {
    const guest = t.browser();
    await guest.mutate("shared.open", { token, password });
    await nora.mutate("album.stopSharing", { id: albumId });
    expect((await guest.query("shared.get", { token })).status).toBe(404);
    expect((await get(guest, `/api/media/photo/${photoId}/small`)).statusCode).toBe(401);
    expect((await album(albumId)).share).toBeNull();

    const again = (await nora.mutate("album.share", { id: albumId })).data;
    expect(again.link).not.toBe(`${PUBLIC_URL}/shared/${token}`);
    expect((await get(guest, `/api/media/photo/${photoId}/small`)).statusCode).toBe(401);
  });

  it("closes the album for guests when a member removes it", async () => {
    const guest = t.browser();
    await guest.mutate("shared.open", { token, password });
    await nora.mutate("album.remove", { id: albumId });
    expect((await guest.query("shared.get", { token })).status).toBe(404);
    expect((await get(guest, `/api/media/photo/${photoId}/small`)).statusCode).toBe(401);
  });

  it("stops a guest who tries many passwords", async () => {
    const guest = t.browser();
    for (let attempt = 0; attempt < 10; attempt++) {
      expect((await guest.mutate("shared.open", { token, password: "no" })).status).toBe(403);
    }
    const stopped = await guest.mutate("shared.open", { token, password });
    expect(stopped.status).toBe(429);
  });

  it("shows the album of a link to a member with no password", async () => {
    expect((await nora.query("shared.get", { token })).data.album.photos).toHaveLength(1);
  });

  it("gives 404 for a link that does not exist", async () => {
    expect((await t.browser().query("shared.get", { token: "no-such-token" })).status).toBe(404);
  });
});

describe("normalizeSharePassword", () => {
  it("reads what a guest types", () => {
    expect(normalizeSharePassword(" Lantern  otter-PLUM ")).toBe("lantern-otter-plum");
  });
});
