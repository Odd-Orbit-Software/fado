import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { shortName } from "../src/features/install/icon.ts";
import { startTestApp, type TestApp } from "./harness.ts";

let t: TestApp;
beforeEach(async () => {
  t = await startTestApp();
});
afterEach(() => t.close());

const get = (url: string) => t.browser().request({ method: "GET", url });

describe("the site on the home screen of a phone", () => {
  it("makes the short name from the name of the family", () => {
    expect(shortName("The McKinney Family")).toBe("McKinney");
    expect(shortName("Brennan family")).toBe("Brennan");
    expect(shortName("The Family")).toBe("Family");
    expect(shortName("Ó Súilleabháin-Fitzgerald")).toBe("Ó Súilleabhá");
  });

  it("gives a manifest and icons with rings to an install with no crest", async () => {
    const manifest = await get("/api/app/manifest.webmanifest");
    expect(manifest.statusCode).toBe(200);
    expect(manifest.headers["content-type"]).toBe("application/manifest+json; charset=utf-8");
    expect(manifest.json()).toMatchObject({
      name: "Family",
      short_name: "Family",
      start_url: "/",
      display: "standalone",
    });
    const icon = await get("/api/app/icon-192.png");
    expect(icon.statusCode).toBe(200);
    expect(icon.headers["content-type"]).toBe("image/png");
    expect(icon.headers["cache-control"]).toBe("public, max-age=3600");
    expect(await sharp(icon.rawPayload).metadata()).toMatchObject({ width: 192, height: 192 });
    expect((await get("/api/app/icon-100.png")).statusCode).toBe(404);
    expect((await get("/api/app/other.png")).statusCode).toBe(404);
  });

  it("draws the crest of the family on the icons", async () => {
    await t.db.insert(family).values({ name: "The Test Family", setupCompletedAt: new Date() });
    const admin = t.browser();
    await admin.signInAs(
      (await t.addAccount({ email: "a@example.com", name: "Áine", role: "admin" })).id,
    );
    // A red crest, so the test can find it on the white icon.
    const crest = await sharp({
      create: { width: 300, height: 400, channels: 3, background: "#c00000" },
    })
      .png()
      .toBuffer();
    const put = await admin.request({
      method: "PUT",
      url: "/api/media/crest",
      body: crest,
      type: "image/png",
    });
    expect(put.statusCode).toBe(200);

    const manifest = (await get("/api/app/manifest.webmanifest")).json();
    expect(manifest.name).toBe("The Test Family");
    expect(manifest.short_name).toBe("Test");
    expect(manifest.icons).toHaveLength(4);
    const [any, , , maskable] = manifest.icons;
    expect(any).toMatchObject({ sizes: "192x192", purpose: "any" });
    expect(maskable).toMatchObject({ sizes: "512x512", purpose: "maskable" });

    const pixel = async (url: string, x: number, y: number) => {
      const icon = await get(url);
      expect(icon.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
      const { data, info } = await sharp(icon.rawPayload)
        .raw()
        .toBuffer({ resolveWithObject: true });
      const at = (y * info.width + x) * info.channels;
      return [data[at], data[at + 1], data[at + 2]];
    };
    // The middle is the crest. The corner is white.
    expect((await pixel(any.src, 96, 96))[0]).toBeGreaterThan(150);
    expect((await pixel(any.src, 96, 96))[1]).toBeLessThan(60);
    expect(await pixel(any.src, 2, 2)).toEqual([255, 255, 255]);
    // The crest of a maskable icon is smaller: a point that the other icon covers is white.
    expect(await pixel(maskable.src, 256, 80)).toEqual([255, 255, 255]);
    expect((await pixel(maskable.src, 256, 256))[1]).toBeLessThan(60);
  });
});
