import { readFileSync } from "node:fs";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

let t: TestApp;
let nora: Browser;
let pegId: string;

/** A photo for the tests, with a private fact in it. */
const photo = (width = 300, height = 200) =>
  sharp({ create: { width, height, channels: 3, background: { r: 120, g: 90, b: 60 } } })
    .withExif({ IFD0: { Copyright: "A private fact" } })
    .jpeg()
    .toBuffer();

/** A small picture that `heif-enc` made, in the type of an iPhone photo. */
const HEIC = readFileSync(new URL("./files/sample.heic", import.meta.url));
const PDF = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n");
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const NOT_A_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);

beforeEach(async () => {
  t = await startTestApp();
  nora = t.browser();
  await nora.signInAs((await t.addAccount({ email: "nora@example.com", name: "Nora" })).id);
  const added = await nora.mutate("tree.addPerson", {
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
      isLiving: true,
    },
  });
  pegId = added.data.id;
});
afterEach(() => t.close());

const pictureUrl = () => `/api/media/person/${pegId}/picture`;
const putPicture = (browser: Browser, body: Buffer, id = pegId) =>
  browser.request({
    method: "PUT",
    url: `/api/media/person/${id}/picture`,
    body,
    type: "application/octet-stream",
  });
const postFile = (browser: Browser, body: Buffer, name = "Birth certificate", id = pegId) =>
  browser.request({
    method: "POST",
    url: `/api/media/person/${id}/files?name=${encodeURIComponent(name)}`,
    body,
    type: "application/octet-stream",
  });
const peg = async () =>
  (await nora.query("tree.get")).data.people.find((one: { id: string }) => one.id === pegId);
const files = async () => (await nora.query("tree.files", { personId: pegId })).data;

describe("the picture of a person", () => {
  it("stores a picture that only a member can get", async () => {
    expect((await peg()).pictureUrl).toBeNull();
    const upload = await putPicture(nora, await photo());
    expect(upload.statusCode).toBe(200);
    const url = upload.json().pictureUrl as string;
    expect((await peg()).pictureUrl).toBe(url);

    const response = await nora.request({ method: "GET", url });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("image/webp");
    expect(response.headers["cache-control"]).toContain("private");
    expect((await t.browser().request({ method: "GET", url })).statusCode).toBe(401);
  });

  it("makes a large photo smaller and removes the facts of the camera", async () => {
    const { pictureUrl: url } = (await putPicture(nora, await photo(3000, 2000))).json();
    const stored = (await nora.request({ method: "GET", url })).rawPayload;
    const facts = await sharp(stored).metadata();
    expect(facts.width).toBe(1400);
    expect(facts.exif).toBeUndefined();
  });

  it("accepts GIF, TIFF and AVIF, and stores each as WebP", async () => {
    const base = sharp({
      create: { width: 40, height: 30, channels: 3, background: { r: 10, g: 80, b: 160 } },
    });
    const uploads = [
      await base.clone().gif().toBuffer(),
      await base.clone().tiff().toBuffer(),
      await base.clone().avif().toBuffer(),
    ];
    for (const body of uploads) {
      const upload = await putPicture(nora, body);
      expect(upload.statusCode).toBe(200);
      const response = await nora.request({ method: "GET", url: upload.json().pictureUrl });
      expect(response.headers["content-type"]).toBe("image/webp");
      expect(await sharp(response.rawPayload).metadata()).toMatchObject({
        format: "webp",
        width: 40,
        height: 30,
      });
    }
  });

  it("refuses a file that is not a picture", async () => {
    for (const body of [SVG, NOT_A_PNG, PDF]) {
      expect((await putPicture(nora, body)).statusCode).toBe(415);
    }
    expect((await peg()).pictureUrl).toBeNull();
  });

  it("refuses a visitor, and a person who is not on the tree", async () => {
    expect((await putPicture(t.browser(), await photo())).statusCode).toBe(401);
    const noPerson = "00000000-0000-4000-8000-000000000000";
    expect((await putPicture(nora, await photo(), noPerson)).statusCode).toBe(404);
    expect((await putPicture(nora, await photo(), "not-an-id")).statusCode).toBe(404);
  });

  it("lets only an admin change the picture of a locked person", async () => {
    const admin = t.browser();
    await admin.signInAs(
      (await t.addAccount({ email: "a@example.com", name: "Ann", role: "admin" })).id,
    );
    await admin.mutate("tree.setLocked", { id: pegId, locked: true });
    const refused = await putPicture(nora, await photo());
    expect(refused.statusCode).toBe(403);
    expect(refused.json().error).toContain("An admin locked Peg Daly");
    expect((await putPicture(admin, await photo())).statusCode).toBe(200);
  });

  it("records the change, and an undo shows the picture before", async () => {
    const first = (await putPicture(nora, await photo(300, 200))).json().pictureUrl;
    const second = (await putPicture(nora, await photo(200, 300))).json().pictureUrl;
    expect(second).not.toBe(first);
    const history = (await nora.query("tree.history")).data;
    expect(history[0].summary).toBe("changed the picture of Peg Daly");

    await nora.mutate("tree.undo", { actionId: history[0].actionId });
    expect((await peg()).pictureUrl).toBe(first);
    expect((await nora.request({ method: "GET", url: first })).statusCode).toBe(200);
  });

  it("removes the picture, and an undo shows it again", async () => {
    const url = (await putPicture(nora, await photo())).json().pictureUrl;
    const removal = await nora.mutate("tree.removePicture", { id: pegId });
    expect(removal.message).toBeUndefined();
    expect((await peg()).pictureUrl).toBeNull();
    expect((await nora.request({ method: "GET", url: pictureUrl() })).statusCode).toBe(404);
    expect((await nora.mutate("tree.removePicture", { id: pegId })).status).toBe(409);

    await nora.mutate("tree.undo", { actionId: removal.data.actionId });
    expect((await peg()).pictureUrl).toBe(url);
  });
});

describe("the files of a person", () => {
  it("stores a PDF and a picture, and gives each to a member only", async () => {
    const pdf = await postFile(nora, PDF);
    expect(pdf.statusCode).toBe(200);
    expect((await postFile(nora, await photo(), "The wedding, 1959")).statusCode).toBe(200);

    const list = await files();
    expect(list).toMatchObject([
      { name: "Birth certificate", mime: "application/pdf", size: PDF.length, addedByName: "Nora" },
      { name: "The wedding, 1959", mime: "image/jpeg", addedByName: "Nora" },
    ]);

    const response = await nora.request({ method: "GET", url: list[0].url });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("application/pdf");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["content-disposition"]).toBe(
      "inline; filename*=UTF-8''Birth%20certificate.pdf",
    );
    expect(response.rawPayload.equals(PDF)).toBe(true);
    expect((await t.browser().request({ method: "GET", url: list[0].url })).statusCode).toBe(401);
  });

  it("accepts GIF, TIFF and AVIF pictures and keeps them as they are", async () => {
    const base = sharp({
      create: { width: 40, height: 30, channels: 3, background: { r: 10, g: 80, b: 160 } },
    });
    const uploads = [
      {
        body: await base.clone().gif().toBuffer(),
        mime: "image/gif",
        end: ".gif",
        shows: "inline",
      },
      {
        body: await base.clone().tiff().toBuffer(),
        mime: "image/tiff",
        end: ".tif",
        shows: "attachment",
      },
      {
        body: await base.clone().avif().toBuffer(),
        mime: "image/avif",
        end: ".avif",
        shows: "inline",
      },
    ];
    for (const upload of uploads) {
      expect((await postFile(nora, upload.body, "A scan")).statusCode).toBe(200);
      const file = (await files()).at(-1);
      expect(file.mime).toBe(upload.mime);
      const response = await nora.request({ method: "GET", url: file.url });
      expect(response.headers["content-type"]).toBe(upload.mime);
      expect(response.headers["content-disposition"]).toBe(
        `${upload.shows}; filename*=UTF-8''A%20scan${upload.end}`,
      );
      expect(response.rawPayload.equals(upload.body)).toBe(true);
    }
  });

  it("reads a HEIC picture from an iPhone and keeps it as a JPEG file", async () => {
    expect((await postFile(nora, HEIC, "From the phone")).statusCode).toBe(200);
    const file = (await files()).at(-1);
    expect(file.mime).toBe("image/jpeg");
    const response = await nora.request({ method: "GET", url: file.url });
    const shown = await sharp(response.rawPayload).metadata();
    expect([shown.format, shown.width, shown.height]).toEqual(["jpeg", 64, 48]);

    // The same picture as the picture of the person.
    expect((await putPicture(nora, HEIC)).statusCode).toBe(200);
    const picture = await nora.request({ method: "GET", url: (await peg()).pictureUrl });
    expect((await sharp(picture.rawPayload).metadata()).format).toBe("webp");
  });

  it("refuses a file that says that it is HEIC and has no picture", async () => {
    // The first box of a HEIC file: its size, "ftyp", then the brands.
    const heic = Buffer.concat([
      Buffer.from([0, 0, 0, 24]),
      Buffer.from("ftypheic\0\0\0\0mif1heic"),
      Buffer.alloc(40),
    ]);
    expect((await postFile(nora, heic)).statusCode).toBe(415);
  });

  it("refuses other types of file, a file with no name and a visitor", async () => {
    expect((await postFile(nora, SVG)).statusCode).toBe(415);
    expect((await postFile(nora, Buffer.from("MZ a program"))).statusCode).toBe(415);
    expect((await postFile(nora, PDF, "  ")).statusCode).toBe(400);
    expect((await postFile(t.browser(), PDF)).statusCode).toBe(401);
    expect(await files()).toEqual([]);
  });

  it("removes control characters from the name", async () => {
    await postFile(nora, PDF, "A letter\r\nfrom\tKit");
    expect((await files())[0].name).toBe("A letter from Kit");
  });

  it("removes a file, and an undo puts it back", async () => {
    await postFile(nora, PDF);
    const [file] = await files();
    const removal = await nora.mutate("tree.removeFile", { id: file.id });
    expect(removal.message).toBeUndefined();
    expect(await files()).toEqual([]);
    expect((await nora.request({ method: "GET", url: file.url })).statusCode).toBe(404);
    expect((await nora.query("tree.history")).data[0].summary).toBe("removed a file from Peg Daly");

    await nora.mutate("tree.undo", { actionId: removal.data.actionId });
    expect(await files()).toMatchObject([{ id: file.id, name: "Birth certificate" }]);
    expect((await nora.request({ method: "GET", url: file.url })).statusCode).toBe(200);
  });

  it("undoes the upload of a file", async () => {
    await postFile(nora, PDF);
    const [action] = (await nora.query("tree.history")).data;
    expect(action.summary).toBe("added a file to Peg Daly");
    await nora.mutate("tree.undo", { actionId: action.actionId });
    expect(await files()).toEqual([]);
  });

  it("puts the files back when a member undoes the removal of the person", async () => {
    await postFile(nora, PDF);
    const removal = await nora.mutate("tree.removePerson", { id: pegId });
    expect(await files()).toEqual([]);
    const undo = await nora.mutate("tree.undo", { actionId: removal.data.actionId });
    expect(undo.message).toBeUndefined();
    expect(await files()).toMatchObject([{ name: "Birth certificate" }]);
  });
});
