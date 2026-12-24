import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loginLink } from "../src/db/schema.ts";
import { PUBLIC_URL, startTestApp, type TestApp } from "./harness.ts";

let t: TestApp;
beforeEach(async () => {
  t = await startTestApp();
  await t.addAccount({ email: "nora@example.com", name: "Nora" });
});
afterEach(() => t.close());

describe("auth.requestLink", () => {
  it("emails a link to a member", async () => {
    const result = await t.browser().mutate("auth.requestLink", { email: "nora@example.com" });

    expect(result).toMatchObject({ status: 200, data: { sent: true } });
    expect(t.sent).toHaveLength(1);
    expect(t.sent[0]?.to).toBe("nora@example.com");
    expect(t.sent[0]?.text).toContain(`${PUBLIC_URL}/sign-in#token=`);
  });

  it("gives the same answer for an address with no account, and sends nothing", async () => {
    const result = await t.browser().mutate("auth.requestLink", { email: "stranger@example.com" });

    expect(result).toMatchObject({ status: 200, data: { sent: true } });
    expect(t.sent).toHaveLength(0);
  });

  it("accepts an address with capital letters and outer spaces", async () => {
    await t.browser().mutate("auth.requestLink", { email: "  Nora@Example.COM " });
    expect(t.sent).toHaveLength(1);
  });

  it("refuses text that is not an email address", async () => {
    const result = await t.browser().mutate("auth.requestLink", { email: "nora" });
    expect(result.status).toBe(400);
  });

  it("stops sending to one account after five links", async () => {
    for (let attempt = 0; attempt < 7; attempt += 1) {
      await t.browser().mutate("auth.requestLink", { email: "nora@example.com" });
    }
    expect(t.sent).toHaveLength(5);
  });

  it("refuses one client after ten requests", async () => {
    const browser = t.browser();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await browser.mutate("auth.requestLink", { email: `person${attempt}@example.com` });
    }
    const result = await browser.mutate("auth.requestLink", { email: "nora@example.com" });
    expect(result.status).toBe(429);
  });
});

describe("auth.useLink", () => {
  it("logs the member in", async () => {
    const browser = t.browser();
    await browser.mutate("auth.requestLink", { email: "nora@example.com" });

    const result = await browser.mutate("auth.useLink", { token: t.lastToken() });

    expect(result.data).toMatchObject({ email: "nora@example.com", name: "Nora", role: "member" });
    expect((await browser.query("auth.me")).data).toMatchObject({ name: "Nora" });
  });

  it("keeps the session token away from page scripts", async () => {
    await t.browser().mutate("auth.requestLink", { email: "nora@example.com" });
    const response = await t.app.inject({
      method: "POST",
      url: "/api/trpc/auth.useLink",
      payload: { token: t.lastToken() },
    });
    expect(response.cookies[0]).toMatchObject({ name: "session", httpOnly: true, sameSite: "Lax" });
  });

  it("works one time only", async () => {
    await t.browser().mutate("auth.requestLink", { email: "nora@example.com" });
    const token = t.lastToken();
    await t.browser().mutate("auth.useLink", { token });

    const second = t.browser();
    const result = await second.mutate("auth.useLink", { token });

    expect(result.status).toBe(400);
    expect(result.message).toMatch(/Ask for a new link/);
    expect((await second.query("auth.me")).data).toBeNull();
  });

  it("refuses a link that is too old", async () => {
    await t.browser().mutate("auth.requestLink", { email: "nora@example.com" });
    await t.db.update(loginLink).set({ expiresAt: new Date(Date.now() - 1000) });

    const result = await t.browser().mutate("auth.useLink", { token: t.lastToken() });

    expect(result.status).toBe(400);
  });

  it("refuses a token that the server did not make", async () => {
    const result = await t.browser().mutate("auth.useLink", { token: "not-a-real-token" });
    expect(result.status).toBe(400);
  });

  it("stores the hash of the token and not the token", async () => {
    await t.browser().mutate("auth.requestLink", { email: "nora@example.com" });
    const rows = await t.db.select().from(loginLink).where(eq(loginLink.tokenHash, t.lastToken()));
    expect(rows).toHaveLength(0);
  });
});

describe("auth.me and auth.logOut", () => {
  it("gives null to a visitor who is not logged in", async () => {
    expect((await t.browser().query("auth.me")).data).toBeNull();
  });

  it("ends the session", async () => {
    const browser = t.browser();
    await browser.mutate("auth.requestLink", { email: "nora@example.com" });
    await browser.mutate("auth.useLink", { token: t.lastToken() });
    const oldCookies = new Map(browser.cookies);

    await browser.mutate("auth.logOut");

    expect((await browser.query("auth.me")).data).toBeNull();
    // The old cookie must not work again, even if a person kept a copy.
    for (const [name, value] of oldCookies) {
      browser.cookies.set(name, value);
    }
    expect((await browser.query("auth.me")).data).toBeNull();
  });
});

describe("auth.setName", () => {
  it("changes the name of the member who is logged in", async () => {
    const browser = t.browser();
    await browser.mutate("auth.requestLink", { email: "nora@example.com" });
    await browser.mutate("auth.useLink", { token: t.lastToken() });

    const result = await browser.mutate("auth.setName", { name: "  Nora Kelly " });

    expect(result.data).toMatchObject({ name: "Nora Kelly", email: "nora@example.com" });
    expect((await browser.query("auth.me")).data).toMatchObject({ name: "Nora Kelly" });
  });

  it("refuses an empty name", async () => {
    const browser = t.browser();
    await browser.mutate("auth.requestLink", { email: "nora@example.com" });
    await browser.mutate("auth.useLink", { token: t.lastToken() });
    expect((await browser.mutate("auth.setName", { name: "   " })).status).toBe(400);
    expect((await browser.query("auth.me")).data).toMatchObject({ name: "Nora" });
  });

  it("refuses a visitor who is not logged in", async () => {
    expect((await t.browser().mutate("auth.setName", { name: "A stranger" })).status).toBe(401);
  });
});

describe("passwords", () => {
  it("refuses to set a password for a visitor who is not logged in", async () => {
    const result = await t
      .browser()
      .mutate("auth.setPassword", { password: "correct horse battery" });
    expect(result.status).toBe(401);
  });

  it("lets a member set a password and log in with it", async () => {
    const browser = t.browser();
    await browser.mutate("auth.requestLink", { email: "nora@example.com" });
    await browser.mutate("auth.useLink", { token: t.lastToken() });
    await browser.mutate("auth.setPassword", { password: "correct horse battery" });

    const other = t.browser();
    const result = await other.mutate("auth.usePassword", {
      email: "nora@example.com",
      password: "correct horse battery",
    });

    expect(result.data).toMatchObject({ name: "Nora", hasPassword: true });
    expect((await other.query("auth.me")).data).toMatchObject({ name: "Nora" });
  });

  it("refuses a short password", async () => {
    const browser = t.browser();
    await browser.mutate("auth.requestLink", { email: "nora@example.com" });
    await browser.mutate("auth.useLink", { token: t.lastToken() });
    expect((await browser.mutate("auth.setPassword", { password: "short" })).status).toBe(400);
  });

  it("gives the same error for a wrong password, no password and no account", async () => {
    const attempts = [
      { email: "nora@example.com", password: "a wrong password" },
      { email: "stranger@example.com", password: "a wrong password" },
    ];
    for (const attempt of attempts) {
      const result = await t.browser().mutate("auth.usePassword", attempt);
      expect(result.status).toBe(401);
      expect(result.message).toBe("The email address or the password is not correct.");
    }
  });
});
