import { DEFAULT_INKS } from "@app/shared";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { family } from "../src/db/schema.ts";
import { startTestApp, type TestApp } from "./harness.ts";

let t: TestApp;
beforeEach(async () => {
  t = await startTestApp();
});
afterEach(() => t.close());

describe("health", () => {
  it("reports ok when the database responds", async () => {
    expect(await t.browser().query("health")).toMatchObject({
      status: 200,
      data: { status: "ok" },
    });
  });
});

describe("family.public", () => {
  it("reports that the family is not set up when there is no family", async () => {
    const { data } = await t.browser().query("family.public");
    expect(data).toEqual({ isSetUp: false, name: null, crestUrl: null, inks: DEFAULT_INKS });
  });

  it("gives the family name when the setup is complete", async () => {
    await t.db
      .insert(family)
      .values({ name: "The Ó Ceallaigh Family", setupCompletedAt: new Date() });
    const { data } = await t.browser().query("family.public");
    expect(data).toEqual({
      isSetUp: true,
      name: "The Ó Ceallaigh Family",
      crestUrl: null,
      inks: DEFAULT_INKS,
    });
  });

  it("keeps the family to one row", async () => {
    await t.db.insert(family).values({ name: "First" });
    await expect(t.db.insert(family).values({ id: 2, name: "Second" })).rejects.toThrow();
  });
});

describe("family.setName", () => {
  beforeEach(async () => {
    await t.db.insert(family).values({ name: "The Kelly Family", setupCompletedAt: new Date() });
  });

  it("lets an admin change the name of the family", async () => {
    const admin = t.browser();
    await admin.signInAs(
      (await t.addAccount({ email: "a@example.com", name: "Ada", role: "admin" })).id,
    );

    expect((await admin.mutate("family.setName", { name: "The Kelly-Byrne Family" })).status).toBe(
      200,
    );
    expect((await t.browser().query("family.public")).data.name).toBe("The Kelly-Byrne Family");
  });

  it("refuses a member who is not an admin", async () => {
    const member = t.browser();
    await member.signInAs((await t.addAccount({ email: "m@example.com", name: "Mo" })).id);

    expect((await member.mutate("family.setName", { name: "Mine" })).status).toBe(403);
    expect((await t.browser().query("family.public")).data.name).toBe("The Kelly Family");
  });

  it("refuses a visitor who is not logged in", async () => {
    expect((await t.browser().mutate("family.setName", { name: "Mine" })).status).toBe(401);
  });
});

describe("errors", () => {
  it("does not send a stack trace to the browser", async () => {
    const response = await t.app.inject({ method: "POST", url: "/api/trpc/auth.setPassword" });
    expect(response.statusCode).toBeGreaterThanOrEqual(400);
    expect(response.body).not.toContain("stack");
    expect(response.body).not.toContain("node_modules");
  });
});

describe("addresses that are not API calls", () => {
  it("gives 404 for an API address that does not exist", async () => {
    const response = await t.app.inject({ method: "GET", url: "/api/nothing" });
    expect(response.statusCode).toBe(404);
  });
});
