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

  it("gives each member's name and role, sorted by name, without the email address of the others", async () => {
    const sean = await t.addAccount({ email: "sean@example.com", name: "Seán", role: "admin" });
    const nora = await t.addAccount({ email: "nora@example.com", name: "Nora" });
    const browser = t.browser();
    await browser.signInAs(nora.id);

    const result = await browser.query("family.members");

    expect(result.status).toBe(200);
    expect(result.data).toEqual([
      // A member sees their own address.
      {
        id: nora.id,
        name: "Nora",
        role: "member",
        phone: "",
        address: "",
        email: "nora@example.com",
      },
      { id: sean.id, name: "Seán", role: "admin", phone: "", address: "" },
    ]);
  });

  it("shows the contact details that a member gives, and the email only when the member wants", async () => {
    const sean = await t.addAccount({ email: "sean@example.com", name: "Seán" });
    const nora = await t.addAccount({ email: "nora@example.com", name: "Nora" });
    const seanBrowser = t.browser();
    await seanBrowser.signInAs(sean.id);
    const noraBrowser = t.browser();
    await noraBrowser.signInAs(nora.id);
    const seanFor = async () =>
      (await noraBrowser.query("family.members")).data.find(
        (one: { id: string }) => one.id === sean.id,
      );

    const set = await seanBrowser.mutate("auth.setContact", {
      phone: "  +353 (87) 123-4567 ",
      address: " 4 Strand Street \n\n  Dingle\nCo. Kerry  ",
      showEmail: false,
    });
    expect(set.data).toMatchObject({
      phone: "+353 (87) 123-4567",
      address: "4 Strand Street\nDingle\nCo. Kerry",
      showEmail: false,
    });
    expect(await seanFor()).toEqual({
      id: sean.id,
      name: "Seán",
      role: "member",
      phone: "+353 (87) 123-4567",
      address: "4 Strand Street\nDingle\nCo. Kerry",
    });
    expect((await seanBrowser.query("auth.me")).data).toMatchObject({
      phone: "+353 (87) 123-4567",
    });

    await seanBrowser.mutate("auth.setContact", { phone: "", address: "", showEmail: true });
    expect(await seanFor()).toMatchObject({ phone: "", address: "", email: "sean@example.com" });

    // Letters are not a phone number. A visitor has no contact details.
    expect(
      (
        await seanBrowser.mutate("auth.setContact", {
          phone: "call me",
          address: "",
          showEmail: false,
        })
      ).status,
    ).toBe(400);
    expect(
      (await t.browser().mutate("auth.setContact", { phone: "", address: "", showEmail: false }))
        .status,
    ).toBe(401);
    expect((await t.browser().query("family.members")).status).toBe(401);
  });

  it("gives an admin the email addresses too", async () => {
    const sean = await t.addAccount({ email: "sean@example.com", name: "Seán", role: "admin" });
    await t.addAccount({ email: "nora@example.com", name: "Nora" });
    const browser = t.browser();
    await browser.signInAs(sean.id);
    expect((await browser.query("family.members")).data).toMatchObject([
      { name: "Nora", email: "nora@example.com" },
      { name: "Seán", email: "sean@example.com" },
    ]);
  });
});

describe("what an admin does for a member", () => {
  let admin: ReturnType<TestApp["browser"]>;
  let nora: ReturnType<TestApp["browser"]>;
  let adminId: string;
  let noraId: string;

  beforeEach(async () => {
    adminId = (await t.addAccount({ email: "sean@example.com", name: "Seán", role: "admin" })).id;
    noraId = (await t.addAccount({ email: "nora@example.com", name: "Nora" })).id;
    admin = t.browser();
    await admin.signInAs(adminId);
    nora = t.browser();
    await nora.signInAs(noraId);
  });
  const roles = async () =>
    Object.fromEntries(
      (await admin.query("family.members")).data.map((one: { name: string; role: string }) => [
        one.name,
        one.role,
      ]),
    );

  it("makes a member an admin and back, and always keeps one admin", async () => {
    await admin.mutate("family.setRole", { accountId: noraId, role: "admin" });
    expect(await roles()).toEqual({ Nora: "admin", Seán: "admin" });
    await nora.mutate("family.setRole", { accountId: adminId, role: "member" });
    expect(await roles()).toEqual({ Nora: "admin", Seán: "member" });
    const last = await nora.mutate("family.setRole", { accountId: noraId, role: "member" });
    expect(last.status).toBe(400);
    expect(last.message).toContain("needs one admin");
    expect(
      (await admin.mutate("family.setRole", { accountId: noraId, role: "member" })).status,
    ).toBe(403);
  });

  it("changes the email address of a member, and stops the links to the old address", async () => {
    await t.browser().mutate("auth.requestLink", { email: "nora@example.com" });
    const oldToken = t.sent.at(-1)?.text.match(/#token=([\w-]+)/)?.[1];
    await admin.mutate("family.setEmail", { accountId: noraId, email: "Nora@New.example" });
    expect((await nora.query("auth.me")).data.email).toBe("nora@new.example");
    expect((await t.browser().mutate("auth.useLink", { token: oldToken })).status).toBe(400);

    const taken = await admin.mutate("family.setEmail", {
      accountId: noraId,
      email: "sean@example.com",
    });
    expect(taken.status).toBe(409);
    expect(
      (await nora.mutate("family.setEmail", { accountId: noraId, email: "x@example.com" })).status,
    ).toBe(403);
  });

  it("removes a member, and keeps what the member put on the site", async () => {
    const albumId = (await nora.mutate("album.create", { name: "Dingle", date: null })).data.id;
    expect((await admin.mutate("family.removeMember", { accountId: adminId })).status).toBe(400);
    expect((await nora.mutate("family.removeMember", { accountId: adminId })).status).toBe(403);

    await admin.mutate("family.removeMember", { accountId: noraId });
    expect(await roles()).toEqual({ Seán: "admin" });
    // The session of the member stops.
    expect((await nora.query("auth.me")).data).toBeNull();
    expect((await admin.query("album.get", { id: albumId })).data).toMatchObject({
      name: "Dingle",
      createdByName: null,
    });
    // No link goes to the address of an account that is not there.
    const before = t.sent.length;
    await t.browser().mutate("auth.requestLink", { email: "nora@example.com" });
    expect(t.sent).toHaveLength(before);
  });
});

describe("a member who changes their own email address", () => {
  it("gets a link at the new address, and the address changes when the member uses it", async () => {
    const noraId = (await t.addAccount({ email: "nora@example.com", name: "Nora" })).id;
    await t.addAccount({ email: "sean@example.com", name: "Seán" });
    const nora = t.browser();
    await nora.signInAs(noraId);

    expect(
      (await nora.mutate("auth.requestEmailChange", { email: "sean@example.com" })).status,
    ).toBe(409);
    expect(
      (await nora.mutate("auth.requestEmailChange", { email: "nora@example.com" })).status,
    ).toBe(400);
    await nora.mutate("auth.requestEmailChange", { email: "nora@new.example" });
    const mail = t.sent.at(-1);
    expect(mail?.to).toBe("nora@new.example");
    expect(mail?.subject).toContain("Confirm your new email address");
    // The address does not change before the member uses the link.
    expect((await nora.query("auth.me")).data.email).toBe("nora@example.com");

    const token = mail?.text.match(/#token=([\w-]+)/)?.[1];
    const phone = t.browser();
    expect((await phone.mutate("auth.useLink", { token })).data.email).toBe("nora@new.example");
    expect((await nora.query("auth.me")).data.email).toBe("nora@new.example");
    await t.idle();
    // The old address gets one email that says so.
    expect(t.sent.at(-1)).toMatchObject({ to: "nora@example.com" });
    expect(t.sent.at(-1)?.text).toContain("nora@new.example");
    expect((await t.browser().mutate("auth.useLink", { token })).status).toBe(400);
  });
});
