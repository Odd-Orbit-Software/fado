import { afterEach, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./harness.ts";

const SETUP_TOKEN = "the-setup-token-from-the-log";
const details = { familyName: "The McKinney Family", name: "Pat", email: "Pat@Example.com" };

let t: TestApp;
afterEach(() => t.close());

describe("setup", () => {
  it("reports that a new install needs setup", async () => {
    t = await startTestApp({ setupToken: SETUP_TOKEN });
    expect((await t.browser().query("setup.status")).data).toEqual({ needsSetup: true });
  });

  it("makes the family and the first admin, and logs the admin in", async () => {
    t = await startTestApp({ setupToken: SETUP_TOKEN });
    const browser = t.browser();

    const result = await browser.mutate("setup.complete", { setupToken: SETUP_TOKEN, ...details });

    expect(result.data).toMatchObject({ email: "pat@example.com", name: "Pat", role: "admin" });
    expect((await browser.query("auth.me")).data).toMatchObject({ role: "admin" });
    expect((await browser.query("setup.status")).data).toEqual({ needsSetup: false });
    expect((await browser.query("family.public")).data).toMatchObject({
      isSetUp: true,
      name: "The McKinney Family",
    });
  });

  it("refuses a wrong setup token", async () => {
    t = await startTestApp({ setupToken: SETUP_TOKEN });
    const result = await t
      .browser()
      .mutate("setup.complete", { setupToken: "a guess", ...details });
    expect(result.status).toBe(403);
    expect((await t.browser().query("setup.status")).data).toEqual({ needsSetup: true });
  });

  it("refuses every token when the server started with accounts", async () => {
    t = await startTestApp();
    const result = await t
      .browser()
      .mutate("setup.complete", { setupToken: SETUP_TOKEN, ...details });
    expect(result.status).toBe(403);
  });

  it("works one time only", async () => {
    t = await startTestApp({ setupToken: SETUP_TOKEN });
    await t.browser().mutate("setup.complete", { setupToken: SETUP_TOKEN, ...details });

    const second = await t.browser().mutate("setup.complete", {
      setupToken: SETUP_TOKEN,
      ...details,
      email: "intruder@example.com",
    });

    expect(second.status).toBe(403);
    expect(second.message).toBe("This site is already set up.");
  });
});
