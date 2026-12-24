import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { startTestApp, type TestApp } from "./harness.ts";

type Colour = { r: number; g: number; b: number };
const ALMOST_WHITE: Colour = { r: 253, g: 253, b: 254 };
const GREEN: Colour = { r: 0, g: 110, b: 40 };

/**
 * A picture of a crest for the tests: a green square on a ground, with a white square
 * inside the green square.
 */
function picture({
  ground = ALMOST_WHITE,
  size = 200,
  format = "png" as "png" | "jpeg" | "webp",
} = {}) {
  const part = (side: number, colour: Colour) =>
    sharp({ create: { width: side, height: side, channels: 3, background: colour } })
      .png()
      .toBuffer();
  return Promise.all([part(size / 2, GREEN), part(size / 5, { r: 255, g: 255, b: 255 })]).then(
    ([square, hole]) =>
      sharp({ create: { width: size, height: size, channels: 3, background: ground } })
        .composite([{ input: square as Buffer }, { input: hole as Buffer }])
        .withExif({ IFD0: { Copyright: "A private fact" } })
        .toFormat(format, { quality: 100 })
        .toBuffer(),
  );
}

/** The colour and the opacity of one pixel of a stored crest. */
async function pixelOf(image: Buffer, x: number, y: number) {
  const { data, info } = await sharp(image)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * 4;
  return { r: data[at], g: data[at + 1], b: data[at + 2], alpha: data[at + 3] };
}

/** The stored crest is a little different from the upload, because its file format saves space. */
const near = (pixel: Colour & { alpha: number }) => ({
  r: expect.closeTo(pixel.r, -1),
  g: expect.closeTo(pixel.g, -1),
  b: expect.closeTo(pixel.b, -1),
  alpha: pixel.alpha,
});

// Files that have the correct first bytes of a type, and no picture after them.
const NOT_A_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
const SVG = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

let t: TestApp;
let admin: ReturnType<TestApp["browser"]>;

beforeEach(async () => {
  t = await startTestApp();
  await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
  admin = t.browser();
  await admin.signInAs(
    (await t.addAccount({ email: "a@example.com", name: "Ann", role: "admin" })).id,
  );
});
afterEach(() => t.close());

const put = (browser: ReturnType<TestApp["browser"]>, body: Buffer, type = "image/png") =>
  browser.request({ method: "PUT", url: "/api/media/crest", body, type });

describe("the crest", () => {
  it("gives 404 when the family has no crest", async () => {
    const response = await t.browser().request({ method: "GET", url: "/api/media/crest" });
    expect(response.statusCode).toBe(404);
  });

  it("lets an admin upload a crest that each visitor can then get", async () => {
    const upload = await put(admin, await picture());
    expect(upload.statusCode).toBe(200);
    const { crestUrl } = upload.json();

    const publicFamily = await t.browser().query("family.public");
    expect(publicFamily.data.crestUrl).toBe(crestUrl);
    // The colours of the site come from the crest: the green of the square.
    expect(publicFamily.data.inks.deep).toMatch(/^#00[4-7][0-9a-f]2[0-9a-f]$/);

    const response = await t.browser().request({ method: "GET", url: crestUrl });
    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toBe("image/webp");
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect((await sharp(response.rawPayload).metadata()).width).toBe(200);
  });

  const stored = async (upload: Buffer, type = "image/png") => {
    const { crestUrl } = (await put(admin, upload, type)).json();
    return (await t.browser().request({ method: "GET", url: crestUrl })).rawPayload;
  };

  it("makes an almost white background clear, and keeps the white inside the crest", async () => {
    const crest = await stored(await picture());
    expect((await pixelOf(crest, 0, 0)).alpha).toBe(0);
    expect((await pixelOf(crest, 199, 100)).alpha).toBe(0);
    expect(await pixelOf(crest, 62, 62)).toEqual(near({ ...GREEN, alpha: 255 }));
    expect(await pixelOf(crest, 100, 100)).toEqual(near({ r: 255, g: 255, b: 255, alpha: 255 }));
  });

  it("keeps a ground that is not white", async () => {
    const crest = await stored(await picture({ ground: { r: 20, g: 40, b: 90 } }));
    expect(await pixelOf(crest, 0, 0)).toEqual(near({ r: 20, g: 40, b: 90, alpha: 255 }));
  });

  it("stores each type of picture as a WebP file", async () => {
    for (const format of ["png", "jpeg", "webp"] as const) {
      const crest = await stored(await picture({ format }), `image/${format}`);
      expect((await sharp(crest).metadata()).format).toBe("webp");
      expect((await pixelOf(crest, 0, 0)).alpha).toBe(0);
    }
  });

  it("makes a very large picture smaller", async () => {
    const crest = await stored(await picture({ size: 2000 }));
    expect(await sharp(crest).metadata()).toMatchObject({ width: 800, height: 800 });
  });

  it("does not keep the hidden facts of the uploaded file", async () => {
    const upload = await picture({ format: "jpeg" });
    expect((await sharp(upload).metadata()).exif).toBeDefined();
    const crest = await stored(upload, "image/jpeg");
    expect((await sharp(crest).metadata()).exif).toBeUndefined();
    expect(crest.includes("A private fact")).toBe(false);
  });

  it("changes the address when the crest changes", async () => {
    const first = (await put(admin, await picture())).json().crestUrl;
    const second = (await put(admin, await picture({ size: 300 }))).json().crestUrl;
    expect(second).not.toBe(first);
  });

  it("refuses a file that has the first bytes of a picture and is not a picture", async () => {
    expect((await put(admin, NOT_A_PNG)).statusCode).toBe(415);
    expect((await t.browser().query("family.public")).data.crestUrl).toBeNull();
  });

  it("uses the contents of the file and not the type that the browser sends", async () => {
    const response = await put(admin, SVG, "image/png");
    expect(response.statusCode).toBe(415);
    expect((await t.browser().query("family.public")).data.crestUrl).toBeNull();
  });

  it("refuses a file that is larger than 5 MB", async () => {
    const large = Buffer.concat([await picture(), Buffer.alloc(5 * 1024 * 1024)]);
    expect((await put(admin, large)).statusCode).toBe(413);
  });

  it("refuses a visitor who is not logged in", async () => {
    expect((await put(t.browser(), await picture())).statusCode).toBe(401);
  });

  it("refuses a member who is not an admin", async () => {
    const member = t.browser();
    await member.signInAs((await t.addAccount({ email: "m@example.com", name: "Mo" })).id);
    expect((await put(member, await picture())).statusCode).toBe(403);
  });
});
