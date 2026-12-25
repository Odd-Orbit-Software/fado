import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./harness.ts";

let t: TestApp;
let webDist: string;

beforeEach(async () => {
  // A small built web app: one page and one file with a hash in its name.
  webDist = await mkdtemp(path.join(tmpdir(), "app-test-web-"));
  await mkdir(path.join(webDist, "assets"));
  await writeFile(path.join(webDist, "index.html"), "<!doctype html><title>Family</title>");
  await writeFile(path.join(webDist, "assets", "index-abc123.js"), "console.log(1);");
  await mkdir(path.join(webDist, "fonts"));
  await writeFile(path.join(webDist, "fonts", "commissioner-latin-normal.woff2"), "font");
  t = await startTestApp({ webDist });
});
afterEach(async () => {
  await t.close();
  await rm(webDist, { recursive: true, force: true });
});

const get = (url: string) => t.browser().request({ method: "GET", url });

describe("the headers that protect the family", () => {
  it("gives each page the policy for its contents, and tells the browser to ask again", async () => {
    for (const url of ["/", "/stories/some-story", "/index.html"]) {
      const page = await get(url);
      expect(page.statusCode).toBe(200);
      expect(page.headers["content-type"]).toContain("text/html");
      expect(page.headers["cache-control"]).toBe("no-cache");
      const policy = String(page.headers["content-security-policy"]);
      expect(policy).toContain("default-src 'self'");
      expect(policy).toContain("frame-ancestors 'none'");
      expect(policy).not.toContain("script-src");
      expect(page.headers["x-frame-options"]).toBe("DENY");
      expect(page.headers["x-robots-tag"]).toBe("noindex, nofollow");
    }
  });

  it("lets a mail program on a different address get the typefaces", async () => {
    const font = await get("/fonts/commissioner-latin-normal.woff2");
    expect(font.statusCode).toBe(200);
    expect(font.headers["access-control-allow-origin"]).toBe("*");
    expect(font.headers["cache-control"]).toBe("public, max-age=604800");
    // No other file has this header.
    expect((await get("/assets/index-abc123.js")).headers["access-control-allow-origin"]).toBe(
      undefined,
    );
  });

  it("lets a browser keep a built file for a year", async () => {
    const file = await get("/assets/index-abc123.js");
    expect(file.statusCode).toBe(200);
    expect(file.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
    expect(file.headers["x-content-type-options"]).toBe("nosniff");
    expect(file.headers["content-security-policy"]).toBeUndefined();
  });

  it("puts the headers on the answers of the API, and has no HTTPS rule outside production", async () => {
    const answer = await get("/api/trpc/health");
    expect(answer.headers["x-content-type-options"]).toBe("nosniff");
    expect(answer.headers["referrer-policy"]).toBe("same-origin");
    expect(answer.headers["x-robots-tag"]).toBe("noindex, nofollow");
    expect(answer.headers["strict-transport-security"]).toBeUndefined();
    expect((await get("/api/no-such-thing")).statusCode).toBe(404);
  });
});
