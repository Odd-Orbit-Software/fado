import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { invite } from "../src/db/schema.ts";
import { PUBLIC_URL, startTestApp, type TestApp } from "./harness.ts";

let t: TestApp;
let nora: ReturnType<TestApp["browser"]>;

beforeEach(async () => {
  t = await startTestApp();
  const account = await t.addAccount({ email: "nora@example.com", name: "Nora" });
  nora = t.browser();
  await nora.signInAs(account.id);
});
afterEach(() => t.close());

describe("invite.create", () => {
  it("refuses a visitor who is not logged in", async () => {
    const result = await t.browser().mutate("invite.create", { email: "sean@example.com" });
    expect(result.status).toBe(401);
    expect(t.sent).toHaveLength(0);
  });

  it("emails an invite that names the member who sent it", async () => {
    const result = await nora.mutate("invite.create", { email: "Sean@Example.com" });

    expect(result.status).toBe(200);
    expect(t.sent[0]?.to).toBe("sean@example.com");
    expect(t.sent[0]?.subject).toContain("Nora invited you");
    expect(t.sent[0]?.text).toContain(`${PUBLIC_URL}/invite#token=`);
  });

  it("refuses an address that already has an account", async () => {
    const result = await nora.mutate("invite.create", { email: "nora@example.com" });
    expect(result.status).toBe(409);
  });

  it("replaces an open invite to the same address", async () => {
    await nora.mutate("invite.create", { email: "sean@example.com" });
    const firstToken = t.lastToken();
    await nora.mutate("invite.create", { email: "sean@example.com" });

    expect((await t.browser().query("invite.preview", { token: firstToken })).status).toBe(404);
    expect((await t.browser().query("invite.preview", { token: t.lastToken() })).status).toBe(200);
    expect((await nora.query("invite.listOpen")).data).toHaveLength(1);
  });
});

describe("invite.accept", () => {
  it("shows who sent the invite, then makes the account and logs the relative in", async () => {
    await nora.mutate("invite.create", { email: "sean@example.com" });
    const token = t.lastToken();
    const sean = t.browser();

    const preview = await sean.query("invite.preview", { token });
    expect(preview.data).toEqual({ email: "sean@example.com", invitedByName: "Nora" });

    const accepted = await sean.mutate("invite.accept", { token, name: "  Seán  " });
    expect(accepted.data).toMatchObject({
      email: "sean@example.com",
      name: "Seán",
      role: "member",
    });
    expect((await sean.query("auth.me")).data).toMatchObject({ name: "Seán" });
    expect((await nora.query("invite.listOpen")).data).toHaveLength(0);
  });

  it("works one time only", async () => {
    await nora.mutate("invite.create", { email: "sean@example.com" });
    const token = t.lastToken();
    await t.browser().mutate("invite.accept", { token, name: "Seán" });

    const again = await t.browser().mutate("invite.accept", { token, name: "Somebody" });

    expect(again.status).toBe(404);
  });

  it("refuses an invite that is too old", async () => {
    await nora.mutate("invite.create", { email: "sean@example.com" });
    await t.db.update(invite).set({ expiresAt: new Date(Date.now() - 1000) });

    const result = await t
      .browser()
      .mutate("invite.accept", { token: t.lastToken(), name: "Seán" });

    expect(result.status).toBe(404);
    expect(result.message).toMatch(/Ask your relative for a new invite/);
  });

  it("lets the new member invite another relative", async () => {
    await nora.mutate("invite.create", { email: "sean@example.com" });
    const sean = t.browser();
    await sean.mutate("invite.accept", { token: t.lastToken(), name: "Seán" });

    const result = await sean.mutate("invite.create", { email: "aoife@example.com" });

    expect(result.status).toBe(200);
    expect(t.sent.at(-1)?.subject).toContain("Seán invited you");
  });
});

describe("invite.cancel", () => {
  it("lets a member cancel their own invite", async () => {
    const created = await nora.mutate("invite.create", { email: "sean@example.com" });

    expect((await nora.mutate("invite.cancel", { id: created.data.id })).status).toBe(200);
    expect((await t.browser().query("invite.preview", { token: t.lastToken() })).status).toBe(404);
  });

  it("does not let a member cancel the invite of another member", async () => {
    const created = await nora.mutate("invite.create", { email: "sean@example.com" });
    const other = t.browser();
    await other.signInAs((await t.addAccount({ email: "tom@example.com", name: "Tom" })).id);

    expect((await other.mutate("invite.cancel", { id: created.data.id })).status).toBe(404);
  });

  it("lets an admin cancel the invite of a member", async () => {
    const created = await nora.mutate("invite.create", { email: "sean@example.com" });
    const admin = t.browser();
    await admin.signInAs(
      (await t.addAccount({ email: "a@example.com", name: "Ann", role: "admin" })).id,
    );

    expect((await admin.mutate("invite.cancel", { id: created.data.id })).status).toBe(200);
  });
});
