import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { fileName } from "../src/features/archive/export.ts";
import { decodeGedcom } from "../src/features/archive/gedcom.ts";
import { startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let admin: Browser;
let nora: Browser;

const GEDCOM = `0 HEAD
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Peg /Daly/
1 SEX F
1 BIRT
2 DATE 16 JAN 1937
1 FAMS @F1@
0 @I2@ INDI
1 NAME Mick /Brennan/
1 SEX M
1 DEAT
2 DATE 2001
1 FAMS @F1@
0 @I3@ INDI
1 NAME Seán /Brennan/
1 FAMC @F1@
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 CHIL @I3@
1 MARR
2 DATE 1960
0 TRLR
`;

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

const send = (browser: Browser, body: string | Buffer, check = false) =>
  browser.request({
    method: "POST",
    url: `/api/tree/gedcom${check ? "?check=1" : ""}`,
    body: Buffer.isBuffer(body) ? body : Buffer.from(body),
    type: "application/octet-stream",
  });
const tree = async () => (await nora.query("tree.get")).data;

describe("a GEDCOM file", () => {
  it("says what the file has and does not change the tree", async () => {
    const checked = await send(admin, GEDCOM, true);
    expect(checked.json()).toEqual({
      people: 3,
      couples: 1,
      noName: 0,
      isOldSet: false,
      onTree: 0,
    });
    expect((await tree()).people).toEqual([]);
  });

  it("puts the people, the parents and the couples on the tree", async () => {
    expect((await send(admin, GEDCOM)).json()).toMatchObject({ people: 3, couples: 1 });
    const { people, parentLinks, partnerships } = await tree();
    expect(people.map((one: { givenName: string }) => one.givenName).sort()).toEqual([
      "Mick",
      "Peg",
      "Seán",
    ]);
    const id = (name: string) =>
      people.find((one: { givenName: string }) => one.givenName === name).id;
    expect(people.find((one: { givenName: string }) => one.givenName === "Mick")).toMatchObject({
      isLiving: false,
      deathDate: "2001",
    });
    expect(parentLinks).toHaveLength(2);
    expect(parentLinks).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ parentId: id("Peg"), childId: id("Seán"), kind: "birth" }),
      ]),
    );
    expect(partnerships).toMatchObject([{ kind: "married", startDate: "1960" }]);
  });

  it("is one action in the history, and one undo removes all of it", async () => {
    await nora.mutate("tree.addPerson", {
      fields: {
        givenName: "Rose",
        familyName: null,
        birthFamilyName: null,
        knownAs: null,
        sex: null,
        birthDate: null,
        birthPlace: null,
        deathDate: null,
        deathPlace: null,
        isLiving: true,
      },
    });
    const { actionId } = (await send(admin, GEDCOM)).json();
    const history = (await nora.query("tree.history")).data;
    expect(history.map((one: { summary: string }) => one.summary)).toEqual([
      "added 3 people from a GEDCOM file",
      "added Rose",
    ]);
    expect(history[0]).toMatchObject({ actionId, byName: "Áine", undoneAt: null });

    await admin.mutate("tree.undo", { actionId });
    expect((await tree()).people.map((one: { givenName: string }) => one.givenName)).toEqual([
      "Rose",
    ]);
    expect((await tree()).partnerships).toEqual([]);
  });

  it("refuses a member who is not an admin, a visitor and a file that is not GEDCOM", async () => {
    expect((await send(nora, GEDCOM)).statusCode).toBe(403);
    expect((await send(t.browser(), GEDCOM)).statusCode).toBe(401);
    const wrong = await send(admin, "Dear family, here is the tree.");
    expect(wrong.statusCode).toBe(415);
    expect(wrong.json().error).toContain("not a GEDCOM file");
    expect((await tree()).people).toEqual([]);
  });

  it("reads the characters that the file names", () => {
    const utf16 = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from("0 HEAD Seán", "utf16le")]);
    expect(decodeGedcom(utf16).text).toContain("0 HEAD Seán");
    const ansi = Buffer.from("0 HEAD\n1 CHAR ANSI\n0 @I1@ INDI\n1 NAME Se\xe1n /Daly/\n", "latin1");
    expect(decodeGedcom(ansi)).toMatchObject({ isOldSet: false });
    expect(decodeGedcom(ansi).text).toContain("Seán");
    expect(decodeGedcom(Buffer.from("0 HEAD\n1 CHAR ANSEL\n"))).toMatchObject({ isOldSet: true });
    expect(decodeGedcom(Buffer.from("0 HEAD\n1 CHAR UTF-8\n1 NAME Seán"))).toMatchObject({
      isOldSet: false,
    });
  });

  it("gives the tree to each member as a GEDCOM file that the site reads again", async () => {
    await send(admin, GEDCOM);
    const file = await nora.request({ method: "GET", url: "/api/tree/gedcom" });
    expect(file.headers["content-disposition"]).toContain("family-tree.ged");
    expect(file.payload).toContain("1 NAME Peg /Daly/");
    expect(file.payload).toContain("2 DATE 16 JAN 1937");
    expect((await send(admin, file.payload, true)).json()).toMatchObject({
      people: 3,
      couples: 1,
      onTree: 3,
    });
    expect((await t.browser().request({ method: "GET", url: "/api/tree/gedcom" })).statusCode).toBe(
      401,
    );
  });
});

/** The names and the contents of the files in a ZIP file that has no compression for its pictures. */
async function unzip(bytes: Buffer) {
  const { inflateRawSync } = await import("node:zlib");
  const files = new Map<string, Buffer>();
  // The list of the files is at the end of a ZIP file.
  let at = bytes.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = bytes.readUInt16LE(at + 10);
  at = bytes.readUInt32LE(at + 16);
  for (let index = 0; index < count; index += 1) {
    const method = bytes.readUInt16LE(at + 10);
    const size = bytes.readUInt32LE(at + 20);
    const nameLength = bytes.readUInt16LE(at + 28);
    const skip = bytes.readUInt16LE(at + 30) + bytes.readUInt16LE(at + 32);
    const local = bytes.readUInt32LE(at + 42);
    const name = bytes.subarray(at + 46, at + 46 + nameLength).toString("utf8");
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = bytes.subarray(start, start + size);
    files.set(name, method === 0 ? data : inflateRawSync(data));
    at += 46 + nameLength + skip;
  }
  return files;
}

describe("the export of the family", () => {
  const picture = () =>
    sharp({ create: { width: 300, height: 200, channels: 3, background: "#786040" } })
      .jpeg()
      .toBuffer();

  it("gives an admin one ZIP file with the tree, the photos, the stories and the events", async () => {
    await send(admin, GEDCOM);
    const peg = (await tree()).people.find((one: { givenName: string }) => one.givenName === "Peg");
    const albumId = (await nora.mutate("album.create", { name: "Summer: Dingle?", date: "1978" }))
      .data.id;
    const upload = async (url: string) =>
      (
        await nora.request({
          method: "POST",
          url,
          body: await picture(),
          type: "application/octet-stream",
        })
      ).json().id;
    const photoId = await upload(`/api/media/album/${albumId}/photos`);
    await nora.mutate("album.setCaption", { photoId, caption: "The pier" });
    await nora.mutate("album.setPhotoPeople", { photoId, people: [peg.id] });
    const removedAlbum = (await nora.mutate("album.create", { name: "Removed", date: null })).data
      .id;
    await nora.mutate("album.remove", { id: removedAlbum });
    const storyId = (
      await nora.mutate("story.create", {
        title: "The hay shed",
        date: "1976-08",
        body: "Peg saw the smoke.",
        mentions: [{ name: "Peg", personId: peg.id }],
        alsoPeople: [],
        ignoredNames: [],
      })
    ).data.id;
    await upload(`/api/media/story/${storyId}/photos`);
    await nora.mutate("event.create", {
      title: "Dinner",
      date: "2030-01-05",
      time: null,
      place: "",
      details: "",
      tell: false,
    });

    const response = await admin.request({ method: "GET", url: "/api/export" });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("application/zip");
    expect(response.headers["content-disposition"]).toMatch(/family-export-\d{4}-\d\d-\d\d\.zip/);
    const files = await unzip(response.rawPayload);
    const names = [...files.keys()];
    expect(names).toEqual(
      expect.arrayContaining([
        "README.txt",
        "family-tree.ged",
        "data/family.json",
        "data/members.json",
        "data/people.json",
        "data/albums.json",
        "data/stories.json",
        "data/events.json",
        // A name of a folder has no character that a computer refuses.
        "photos/Summer Dingle (1978)/001.webp",
        "stories/1976 - The hay shed/story.txt",
        "stories/1976 - The hay shed/001.webp",
      ]),
    );
    expect(names.some((name) => name.includes("Removed"))).toBe(false);
    const json = (name: string) => JSON.parse(files.get(`data/${name}.json`)?.toString() ?? "");
    expect(files.get("README.txt")?.toString()).toContain("The Test Family");
    expect(files.get("family-tree.ged")?.toString()).toContain("1 NAME Peg /Daly/");
    expect(files.get("stories/1976 - The hay shed/story.txt")?.toString()).toContain(
      "Peg saw the smoke.",
    );
    expect((await sharp(files.get("photos/Summer Dingle (1978)/001.webp")).metadata()).width).toBe(
      300,
    );
    expect(json("albums")).toMatchObject([
      {
        name: "Summer: Dingle?",
        madeBy: "Nora",
        photos: [
          { file: "photos/Summer Dingle (1978)/001.webp", caption: "The pier", people: [peg.id] },
        ],
      },
    ]);
    expect(json("stories")[0]).toMatchObject({ title: "The hay shed", people: [peg.id] });
    expect(json("events")).toMatchObject([
      { name: "Dinner", answers: [{ member: "Nora", going: true }] },
    ]);
    // The export has the email addresses, and it has no password.
    expect(
      json("members")
        .map((one: { email: string }) => one.email)
        .sort(),
    ).toEqual(["admin@example.com", "nora@example.com"]);
    expect(files.get("data/members.json")?.toString()).not.toMatch(/password|hash/i);
  });

  it("refuses a member who is not an admin, and a visitor", async () => {
    expect((await nora.request({ method: "GET", url: "/api/export" })).statusCode).toBe(403);
    expect((await t.browser().request({ method: "GET", url: "/api/export" })).statusCode).toBe(401);
  });

  it("makes names that each computer accepts", () => {
    expect(fileName('Dinner: "Mam" / Dad?', "x")).toBe("Dinner Mam Dad");
    expect(fileName(" ...", "Album")).toBe("Album");
    expect(fileName("a".repeat(200), "x")).toHaveLength(80);
  });
});
