import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./harness.ts";

let t: TestApp;

beforeEach(async () => {
  t = await startTestApp();
});
afterEach(() => t.close());

describe("family.members", () => {
  it("refuses a visitor who is not logged in", async () => {
    expect((await t.browser().query("family.members")).status).toBe(401);
  });

  it("gives each member's name and role, sorted by name, without the email address", async () => {
    const sean = await t.addAccount({ email: "sean@example.com", name: "Seán", role: "admin" });
    const nora = await t.addAccount({ email: "nora@example.com", name: "Nora" });
    const browser = t.browser();
    await browser.signInAs(nora.id);

    const result = await browser.query("family.members");

    expect(result.status).toBe(200);
    expect(result.data).toEqual([
      { id: nora.id, name: "Nora", role: "member" },
      { id: sean.id, name: "Seán", role: "admin" },
    ]);
  });
});
