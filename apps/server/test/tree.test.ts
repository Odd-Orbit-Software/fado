import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./harness.ts";

type Browser = ReturnType<TestApp["browser"]>;

const fields = (givenName: string, more: Record<string, unknown> = {}) => ({
  givenName,
  familyName: "Kelly",
  birthFamilyName: null,
  knownAs: null,
  sex: null,
  birthDate: null,
  birthPlace: null,
  deathDate: null,
  deathPlace: null,
  isLiving: true,
  ...more,
});

let t: TestApp;
let nora: Browser;
let noraAccountId: string;

beforeEach(async () => {
  t = await startTestApp();
  const account = await t.addAccount({ email: "nora@example.com", name: "Nora" });
  noraAccountId = account.id;
  nora = t.browser();
  await nora.signInAs(account.id);
});
afterEach(() => t.close());

/** Adds a person and returns the id. */
async function add(givenName: string, relation?: unknown, more?: Record<string, unknown>) {
  const result = await nora.mutate("tree.addPerson", { fields: fields(givenName, more), relation });
  expect(result.message).toBeUndefined();
  return result.data.id as string;
}

const tree = async (browser: Browser = nora) => (await browser.query("tree.get")).data;

describe("who can use the tree", () => {
  it("refuses a visitor who is not logged in", async () => {
    expect((await t.browser().query("tree.get")).status).toBe(401);
    const result = await t.browser().mutate("tree.addPerson", { fields: fields("Mary") });
    expect(result.status).toBe(401);
  });
});

describe("tree.addPerson", () => {
  it("adds a person with partial dates", async () => {
    const id = await add("Brigid", undefined, {
      sex: "female",
      birthDate: "1902",
      deathDate: "1988-03",
      isLiving: false,
      birthPlace: "  Dingle  ",
      knownAs: "",
    });

    const { people } = await tree();
    expect(people).toHaveLength(1);
    expect(people[0]).toMatchObject({
      id,
      givenName: "Brigid",
      birthDate: "1902",
      deathDate: "1988-03",
      birthPlace: "Dingle",
      knownAs: null,
      isLocked: false,
    });
  });

  it.each(["02-1902", "1902-13", "1902-02-30", "next year"])(
    "refuses the date %s",
    async (date) => {
      const result = await nora.mutate("tree.addPerson", {
        fields: fields("Brigid", { birthDate: date }),
      });
      expect(result.status).toBe(400);
    },
  );

  it("adds a child to a couple in one action", async () => {
    const mary = await add("Mary");
    const john = await add("John", { as: "partner", of: mary });
    const eoin = await add("Eoin", { as: "child", of: mary, otherParent: john });

    const { parentLinks, partnerships } = await tree();
    expect(partnerships).toHaveLength(1);
    expect(parentLinks.map((link: { parentId: string }) => link.parentId).sort()).toEqual(
      [mary, john].sort(),
    );
    expect(parentLinks.every((link: { childId: string }) => link.childId === eoin)).toBe(true);
  });

  it("adds a parent above a person", async () => {
    const mary = await add("Mary");
    const brigid = await add("Brigid", { as: "parent", of: mary });
    expect((await tree()).parentLinks).toMatchObject([
      { parentId: brigid, childId: mary, kind: "birth" },
    ]);
  });

  it("adds nothing when the relative is not on the tree", async () => {
    const result = await nora.mutate("tree.addPerson", {
      fields: fields("Lost"),
      relation: { as: "child", of: "00000000-0000-4000-8000-000000000000" },
    });
    expect(result.status).toBe(404);
    expect((await tree()).people).toHaveLength(0);
  });
});

describe("links", () => {
  it("refuses a link that makes a person their own ancestor", async () => {
    const brigid = await add("Brigid");
    const mary = await add("Mary", { as: "child", of: brigid });
    const eoin = await add("Eoin", { as: "child", of: mary });

    const result = await nora.mutate("tree.addParentLink", { parentId: eoin, childId: brigid });

    expect(result.status).toBe(400);
    expect(result.message).toMatch(/comes from Brigid Kelly on the tree/);
  });

  it("refuses a third birth parent, and accepts a step-parent", async () => {
    const child = await add("Eoin");
    await add("Mary", { as: "parent", of: child });
    await add("John", { as: "parent", of: child });
    const frank = await add("Frank");

    const third = await nora.mutate("tree.addParentLink", { parentId: frank, childId: child });
    expect(third.status).toBe(400);
    expect(third.message).toBe("Eoin Kelly already has two birth parents.");

    const step = await nora.mutate("tree.addParentLink", {
      parentId: frank,
      childId: child,
      kind: "step",
    });
    expect(step.status).toBe(200);
  });

  it("keeps one row for a couple, whichever partner comes first", async () => {
    const mary = await add("Mary");
    const john = await add("John", { as: "partner", of: mary });

    const again = await nora.mutate("tree.addPartnership", { personId: john, partnerId: mary });

    expect(again.status).toBe(409);
    expect((await tree()).partnerships).toHaveLength(1);
  });

  it("removes a parent link and a couple", async () => {
    const mary = await add("Mary");
    const john = await add("John", { as: "partner", of: mary });
    const eoin = await add("Eoin", { as: "child", of: mary });
    const [couple] = (await tree()).partnerships;

    expect(
      (await nora.mutate("tree.removeParentLink", { parentId: mary, childId: eoin })).status,
    ).toBe(200);
    expect((await nora.mutate("tree.removePartnership", { id: couple.id })).status).toBe(200);

    const after = await tree();
    expect(after.parentLinks).toHaveLength(0);
    expect(after.partnerships).toHaveLength(0);
    expect(after.people.map((p: { id: string }) => p.id).sort()).toEqual([mary, john, eoin].sort());
  });
});

describe("history and undo", () => {
  it("lists each action with the name of the member, the newest first", async () => {
    const mary = await add("Mary");
    await nora.mutate("tree.updatePerson", {
      id: mary,
      fields: fields("Mary", { knownAs: "Mam" }),
    });

    const { data } = await nora.query("tree.history");

    expect(data.map((row: { summary: string }) => row.summary)).toEqual([
      "changed Mam",
      "added Mary Kelly",
    ]);
    expect(data[0]).toMatchObject({ byName: "Nora", undoneAt: null });
  });

  it("undoes a change to a person", async () => {
    const mary = await add("Mary", undefined, { birthDate: "1930" });
    const change = await nora.mutate("tree.updatePerson", {
      id: mary,
      fields: fields("Marie", { birthDate: "1931" }),
    });

    const undo = await nora.mutate("tree.undo", { actionId: change.data.actionId });

    expect(undo.data).toEqual({ undone: "changed Marie Kelly" });
    expect((await tree()).people[0]).toMatchObject({ givenName: "Mary", birthDate: "1930" });
    expect((await nora.query("tree.history")).data[0].undoneAt).not.toBeNull();
  });

  it("puts a removed person back with their links", async () => {
    const mary = await add("Mary");
    await add("John", { as: "partner", of: mary });
    await add("Eoin", { as: "child", of: mary });
    await add("Brigid", { as: "parent", of: mary });
    const before = await tree();

    const removal = await nora.mutate("tree.removePerson", { id: mary });
    const during = await tree();
    expect(during.people).toHaveLength(3);
    expect(during.parentLinks).toHaveLength(0);
    expect(during.partnerships).toHaveLength(0);

    const undo = await nora.mutate("tree.undo", { actionId: removal.data.actionId });
    expect(undo.message).toBeUndefined();
    const after = await tree();
    const byId = (rows: { id?: string; parentId?: string }[]) =>
      [...rows].sort((a, b) => (a.id ?? a.parentId ?? "").localeCompare(b.id ?? b.parentId ?? ""));
    expect(byId(after.people)).toEqual(byId(before.people));
    expect(byId(after.parentLinks)).toEqual(byId(before.parentLinks));
    expect(after.partnerships).toEqual(before.partnerships);
  });

  it("puts back the link from a member to a removed person", async () => {
    const mary = await add("Mary");
    await nora.mutate("tree.setMe", { personId: mary });
    const me = async () => (await tree()).viewerPersonId;
    expect(await me()).toBe(mary);

    const removal = await nora.mutate("tree.removePerson", { id: mary });
    expect(await me()).toBeNull();

    const undo = await nora.mutate("tree.undo", { actionId: removal.data.actionId });
    expect(undo.message).toBeUndefined();
    expect(await me()).toBe(mary);
  });

  it("keeps the new choice of a member who chose a different person after the removal", async () => {
    const mary = await add("Mary");
    const brigid = await add("Brigid");
    await nora.mutate("tree.setMe", { personId: mary });
    const removal = await nora.mutate("tree.removePerson", { id: mary });
    await nora.mutate("tree.setMe", { personId: brigid });

    await nora.mutate("tree.undo", { actionId: removal.data.actionId });
    expect((await tree()).viewerPersonId).toBe(brigid);
  });

  it("removes a person and their links when the member undoes the addition", async () => {
    const mary = await add("Mary");
    const addition = await nora.mutate("tree.addPerson", {
      fields: fields("Eoin"),
      relation: { as: "child", of: mary },
    });

    const undo = await nora.mutate("tree.undo", { actionId: addition.data.actionId });
    expect(undo.message).toBeUndefined();

    const after = await tree();
    expect(after.people.map((p: { id: string }) => p.id)).toEqual([mary]);
    expect(after.parentLinks).toHaveLength(0);
  });

  it("refuses to undo an old change after a later change to the same person", async () => {
    const mary = await add("Mary");
    const first = await nora.mutate("tree.updatePerson", { id: mary, fields: fields("Marie") });
    await nora.mutate("tree.updatePerson", { id: mary, fields: fields("Maria") });

    const undo = await nora.mutate("tree.undo", { actionId: first.data.actionId });

    expect(undo.status).toBe(409);
    expect(undo.message).toMatch(/Undo the later change first/);
    expect((await tree()).people[0].givenName).toBe("Maria");
  });

  it("refuses to undo the same action two times", async () => {
    const mary = await add("Mary");
    const change = await nora.mutate("tree.updatePerson", { id: mary, fields: fields("Marie") });
    await nora.mutate("tree.undo", { actionId: change.data.actionId });

    expect((await nora.mutate("tree.undo", { actionId: change.data.actionId })).status).toBe(409);
  });
});

describe("locked people", () => {
  let admin: Browser;
  let mary: string;

  beforeEach(async () => {
    admin = t.browser();
    await admin.signInAs(
      (await t.addAccount({ email: "a@example.com", name: "Ann", role: "admin" })).id,
    );
    mary = await add("Mary");
  });

  it("lets only an admin lock a person", async () => {
    expect((await nora.mutate("tree.setLocked", { id: mary, locked: true })).status).toBe(403);
    expect((await admin.mutate("tree.setLocked", { id: mary, locked: true })).status).toBe(200);
    expect((await tree()).people[0].isLocked).toBe(true);
  });

  it("stops a member, and not an admin, from changing or removing a locked person", async () => {
    await admin.mutate("tree.setLocked", { id: mary, locked: true });

    const change = await nora.mutate("tree.updatePerson", { id: mary, fields: fields("Marie") });
    expect(change.status).toBe(403);
    expect(change.message).toMatch(/An admin locked Mary Kelly/);
    expect((await nora.mutate("tree.removePerson", { id: mary })).status).toBe(403);

    expect(
      (await admin.mutate("tree.updatePerson", { id: mary, fields: fields("Marie") })).status,
    ).toBe(200);
  });
});

describe("tree.setMe", () => {
  it("records which person the member is", async () => {
    const me = await add("Nora");
    expect((await tree()).viewerPersonId).toBeNull();

    await nora.mutate("tree.setMe", { personId: me });
    expect((await tree()).viewerPersonId).toBe(me);

    // The answer goes away with the person, and the account stays.
    await nora.mutate("tree.removePerson", { id: me });
    expect((await tree()).viewerPersonId).toBeNull();
    expect((await nora.query("auth.me")).data).toMatchObject({ id: noraAccountId });
  });
});
