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

describe("tree.linkPerson", () => {
  it("joins two people who are on the tree, as one action", async () => {
    const peg = await add("Peg");
    const mick = await add("Mick");
    const sean = await add("Seán");
    await nora.mutate("tree.linkPerson", {
      personId: mick,
      relation: { as: "partner", of: peg, kind: "married" },
    });
    const linked = await nora.mutate("tree.linkPerson", {
      personId: sean,
      relation: { as: "child", of: peg, kind: "birth", otherParent: mick },
    });
    const now = await tree();
    expect(now.partnerships).toMatchObject([{ kind: "married" }]);
    expect(now.parentLinks).toHaveLength(2);
    const history = (await nora.query("tree.history")).data;
    expect(history[0].summary).toBe("made Seán Kelly a child of Peg Kelly");

    // The same link a second time is a problem, and so is a loop.
    const again = await nora.mutate("tree.linkPerson", {
      personId: peg,
      relation: { as: "parent", of: sean, kind: "birth" },
    });
    expect(again.status).toBe(409);
    const loop = await nora.mutate("tree.linkPerson", {
      personId: sean,
      relation: { as: "parent", of: peg, kind: "birth" },
    });
    expect(loop.status).toBe(400);

    await nora.mutate("tree.undo", { actionId: linked.data.actionId });
    expect((await tree()).parentLinks).toEqual([]);
  });
});

describe("tree.mergePeople", () => {
  it("joins two entries of one person, and one undo makes two entries again", async () => {
    // The first entry of Peg has a husband and a son. The second entry has her parents and a daughter.
    const peg = await add("Peg", undefined, { birthDate: "1937" });
    const mick = await add("Mick", { as: "partner", of: peg, kind: "married" });
    const sean = await add("Seán", { as: "child", of: peg, kind: "birth", otherParent: mick });
    const peg2 = await add("Margaret", undefined, {
      knownAs: "Peg",
      birthDate: "1937-01-16",
      birthPlace: "Dingle",
      deathDate: "2019",
      isLiving: false,
    });
    const hannah = await add("Hannah", { as: "parent", of: peg2, kind: "birth" });
    const aine = await add("Áine", { as: "child", of: peg2, kind: "birth" });
    await nora.mutate("tree.setMe", { personId: peg2 });
    const storyId = (
      await nora.mutate("story.create", {
        title: "The hay shed",
        date: "1976",
        body: "Peg saw the smoke.",
        mentions: [{ name: "Peg", personId: peg2 }],
        alsoPeople: [peg2],
        ignoredNames: [],
      })
    ).data.id;

    const joined = await nora.mutate("tree.mergePeople", { keepId: peg, otherId: peg2 });
    expect(joined.message).toBeUndefined();
    const after = await tree();
    expect(after.people.map((one: { id: string }) => one.id).sort()).toEqual(
      [peg, mick, sean, hannah, aine].sort(),
    );
    // The entry that stays keeps its facts and gets the facts that it did not have.
    expect(after.people.find((one: { id: string }) => one.id === peg)).toMatchObject({
      givenName: "Peg",
      birthDate: "1937",
      birthPlace: "Dingle",
      deathDate: "2019",
      isLiving: false,
    });
    const pairs = after.parentLinks
      .map((link: { parentId: string; childId: string }) => `${link.parentId}>${link.childId}`)
      .sort();
    expect(pairs).toEqual(
      [`${peg}>${sean}`, `${mick}>${sean}`, `${hannah}>${peg}`, `${peg}>${aine}`].sort(),
    );
    expect(after.partnerships).toHaveLength(1);
    expect(after.viewerPersonId).toBe(peg);
    const story = (await nora.query("story.get", { id: storyId })).data;
    expect(story.mentions).toEqual([{ name: "Peg", personId: peg }]);
    expect(story.alsoPeople).toEqual([peg]);
    expect((await nora.query("tree.history")).data[0].summary).toBe(
      "joined two entries of Peg Kelly",
    );

    await nora.mutate("tree.undo", { actionId: joined.data.actionId });
    const back = await tree();
    expect(back.people).toHaveLength(6);
    expect(back.people.find((one: { id: string }) => one.id === peg)).toMatchObject({
      birthPlace: null,
      isLiving: true,
    });
    expect(
      back.parentLinks
        .map((link: { parentId: string; childId: string }) => `${link.parentId}>${link.childId}`)
        .sort(),
    ).toEqual([`${peg}>${sean}`, `${mick}>${sean}`, `${hannah}>${peg2}`, `${peg2}>${aine}`].sort());
  });

  it("refuses two people of one line of the family, two partners and one entry two times", async () => {
    const peg = await add("Peg");
    const mick = await add("Mick", { as: "partner", of: peg, kind: "married" });
    const sean = await add("Seán", { as: "child", of: peg, kind: "birth" });
    const cara = await add("Cara", { as: "child", of: sean, kind: "birth" });
    for (const [keepId, otherId] of [
      [peg, cara],
      [cara, peg],
      [peg, mick],
      [peg, peg],
    ]) {
      expect((await nora.mutate("tree.mergePeople", { keepId, otherId })).status).toBe(400);
    }
    expect((await tree()).people).toHaveLength(4);
  });

  it("keeps two birth parents at most, and one couple for the same two people", async () => {
    const peg = await add("Peg");
    const mick = await add("Mick", { as: "partner", of: peg, kind: "married" });
    await add("Hannah", { as: "parent", of: peg, kind: "birth" });
    await add("Tom", { as: "parent", of: peg, kind: "birth" });
    const peg2 = await add("Peg");
    await add("Johanna", { as: "parent", of: peg2, kind: "birth" });
    await nora.mutate("tree.linkPerson", {
      personId: mick,
      relation: { as: "partner", of: peg2, kind: "partners" },
    });

    await nora.mutate("tree.mergePeople", { keepId: peg, otherId: peg2 });
    const after = await tree();
    expect(
      after.parentLinks.filter((link: { childId: string }) => link.childId === peg),
    ).toHaveLength(2);
    expect(after.partnerships).toMatchObject([{ kind: "married" }]);
    // The third parent stays on the tree with no link.
    expect(after.people).toHaveLength(5);
  });
});

describe("the facts of a couple", () => {
  it("keeps the day of the wedding, changes it back with an undo, and removes the link", async () => {
    const peg = await add("Peg");
    const joe = await add("Joe", { as: "partner", of: peg });
    const una = await add("Una");
    const couple = async () => (await nora.query("tree.get")).data.partnerships[0];

    // The order of the two people does not matter.
    const set = await nora.mutate("tree.setCouple", {
      personId: joe,
      partnerId: peg,
      kind: "married",
      startDate: "1959-09-12",
      endDate: null,
    });
    expect(set.message).toBeUndefined();
    expect(await couple()).toMatchObject({
      kind: "married",
      startDate: "1959-09-12",
      endDate: null,
    });
    const [change] = (await nora.query("tree.history")).data;
    expect(change.summary).toBe("changed the facts of Joe Kelly and Peg Kelly as a couple");

    // The end cannot be before the start. A year is sufficient for a date.
    const wrong = { personId: peg, partnerId: joe, kind: "partners", startDate: "1959-09-12" };
    expect((await nora.mutate("tree.setCouple", { ...wrong, endDate: "1958" })).status).toBe(400);
    const ended = await nora.mutate("tree.setCouple", { ...wrong, endDate: "1959" });
    expect(ended.status).toBe(200);
    expect(await couple()).toMatchObject({ kind: "partners", endDate: "1959" });

    // Two people who are not a couple, and a visitor.
    expect(
      (
        await nora.mutate("tree.setCouple", {
          personId: peg,
          partnerId: una,
          kind: "married",
          startDate: null,
          endDate: null,
        })
      ).status,
    ).toBe(404);
    expect(
      (await t.browser().mutate("tree.removeCouple", { personId: peg, partnerId: joe })).status,
    ).toBe(401);

    // An undo puts the couple back as it was before the change.
    await nora.mutate("tree.undo", { actionId: ended.data.actionId });
    expect(await couple()).toMatchObject({
      kind: "married",
      startDate: "1959-09-12",
      endDate: null,
    });

    const removed = await nora.mutate("tree.removeCouple", { personId: peg, partnerId: joe });
    expect((await nora.query("tree.get")).data.partnerships).toEqual([]);
    expect((await nora.query("tree.get")).data.people).toHaveLength(3);
    await nora.mutate("tree.undo", { actionId: removed.data.actionId });
    expect(await couple()).toMatchObject({ startDate: "1959-09-12" });
  });
});

describe("the dates in the life of a person", () => {
  const dates = async () =>
    ((await tree()).milestones as { id: string; personId: string; date: string; text: string }[])
      .map((one) => `${one.date} ${one.text}`)
      .join("; ");

  it("adds a date, changes it and removes it, and each step has an undo", async () => {
    const peg = await add("Peg", undefined, { birthDate: "1937" });
    const added = await nora.mutate("tree.addMilestone", {
      personId: peg,
      fields: { date: "1958-09", text: "  Moved to Dublin  " },
    });
    expect(added.message).toBeUndefined();
    await nora.mutate("tree.addMilestone", {
      personId: peg,
      fields: { date: "1955", text: "Finished school" },
    });
    // The oldest date is first.
    expect(await dates()).toBe("1955 Finished school; 1958-09 Moved to Dublin");

    const changed = await nora.mutate("tree.updateMilestone", {
      id: added.data.id,
      fields: { date: "1959", text: "Moved to Dublin with Una" },
    });
    expect(await dates()).toBe("1955 Finished school; 1959 Moved to Dublin with Una");
    await nora.mutate("tree.undo", { actionId: changed.data.actionId });
    expect(await dates()).toBe("1955 Finished school; 1958-09 Moved to Dublin");

    const removed = await nora.mutate("tree.removeMilestone", { id: added.data.id });
    expect(await dates()).toBe("1955 Finished school");
    await nora.mutate("tree.undo", { actionId: removed.data.actionId });
    expect(await dates()).toBe("1955 Finished school; 1958-09 Moved to Dublin");

    await nora.mutate("tree.undo", { actionId: added.data.actionId });
    expect(await dates()).toBe("1955 Finished school");
    const history = (await nora.query("tree.history")).data as { summary: string }[];
    expect(history.map((one) => one.summary)).toContain("added a date to the life of Peg Kelly");
  });

  it("refuses a date with no text, a wrong date, an unknown person and a visitor", async () => {
    const peg = await add("Peg");
    const result = async (fields: unknown, personId = peg) =>
      (await nora.mutate("tree.addMilestone", { personId, fields })).status;
    expect(await result({ date: "1958", text: "   " })).toBe(400);
    expect(await result({ date: "58", text: "Moved to Dublin" })).toBe(400);
    expect(await result({ date: "1958-02-30", text: "Moved to Dublin" })).toBe(400);
    expect(await result({ date: "1958", text: "a".repeat(201) })).toBe(400);
    expect(
      await result({ date: "1958", text: "Moved" }, "7b0f0d6e-58f6-4f43-9d2e-3f0a6f0c1a11"),
    ).toBe(404);
    expect(
      (
        await t.browser().mutate("tree.addMilestone", {
          personId: peg,
          fields: { date: "1958", text: "Moved" },
        })
      ).status,
    ).toBe(401);
    expect(
      (await nora.mutate("tree.removeMilestone", { id: "7b0f0d6e-58f6-4f43-9d2e-3f0a6f0c1a11" }))
        .status,
    ).toBe(404);
    expect(await dates()).toBe("");
  });

  it("keeps the dates of a removed person for the undo, and moves them when two entries join", async () => {
    const peg = await add("Peg", undefined, { birthDate: "1937" });
    const second = await add("Margaret", undefined, { birthDate: "1937" });
    await nora.mutate("tree.addMilestone", {
      personId: second,
      fields: { date: "1958", text: "Moved to Dublin" },
    });

    const removed = await nora.mutate("tree.removePerson", { id: second });
    expect(await dates()).toBe("");
    await nora.mutate("tree.undo", { actionId: removed.data.actionId });
    expect(await dates()).toBe("1958 Moved to Dublin");

    const joined = await nora.mutate("tree.mergePeople", { keepId: peg, otherId: second });
    expect(joined.message).toBeUndefined();
    expect((await tree()).milestones).toMatchObject([{ personId: peg, text: "Moved to Dublin" }]);
    await nora.mutate("tree.undo", { actionId: joined.data.actionId });
    expect((await tree()).milestones).toMatchObject([
      { personId: second, text: "Moved to Dublin" },
    ]);
  });

  it("stops a member from adding a date to a locked person", async () => {
    const peg = await add("Peg");
    const admin = await t.addAccount({ email: "admin@example.com", name: "Ann", role: "admin" });
    const ann = t.browser();
    await ann.signInAs(admin.id);
    expect((await ann.mutate("tree.setLocked", { id: peg, locked: true })).message).toBeUndefined();
    expect(
      (
        await nora.mutate("tree.addMilestone", {
          personId: peg,
          fields: { date: "1958", text: "Moved" },
        })
      ).status,
    ).toBe(403);
  });
});

describe("a link of the family that is not correct", () => {
  const links = async () =>
    (await tree()).parentLinks.map((link: { parentId: string; childId: string }) => [
      link.parentId,
      link.childId,
    ]);

  it("removes a person from the children of two parents as one change, with an undo", async () => {
    const tom = await add("Tom");
    const kit = await add("Kit", { as: "partner", of: tom });
    const nora2 = await add("Orla", { as: "child", of: tom });
    await nora.mutate("tree.addParentLink", { parentId: kit, childId: nora2 });
    // A member added the mother of Orla as a sister of Orla.
    const mam = await add("Mam", { as: "child", of: tom });
    await nora.mutate("tree.addParentLink", { parentId: kit, childId: mam });
    expect(await links()).toHaveLength(4);

    const removed = await nora.mutate("tree.removeParents", {
      childId: mam,
      parentIds: [tom, kit],
    });
    expect(removed.message).toBeUndefined();
    expect(await links()).toEqual(
      expect.arrayContaining([
        [tom, nora2],
        [kit, nora2],
      ]),
    );
    expect(await links()).toHaveLength(2);
    // The two people stay on the tree.
    expect((await tree()).people).toHaveLength(4);

    const changes = (await nora.query("tree.history")).data;
    expect(changes[0].summary).toBe(
      "removed the links from the parents Tom Kelly and Kit Kelly to Mam Kelly",
    );

    // The member then adds the correct link.
    expect(
      (await nora.mutate("tree.addParentLink", { parentId: mam, childId: nora2, kind: "step" }))
        .message,
    ).toBeUndefined();

    await nora.mutate("tree.undo", { actionId: removed.data.actionId });
    expect(await links()).toHaveLength(5);
  });

  it("refuses a link that the tree does not have, and removes nothing", async () => {
    const tom = await add("Tom");
    const kit = await add("Kit");
    const orla = await add("Orla", { as: "child", of: tom });
    const result = await nora.mutate("tree.removeParents", {
      childId: orla,
      parentIds: [tom, kit],
    });
    expect(result.status).toBe(404);
    expect(await links()).toHaveLength(1);
    expect(
      (await t.browser().mutate("tree.removeParents", { childId: orla, parentIds: [tom] })).status,
    ).toBe(401);
  });

  it("stops a member when an admin locked the parent or the child", async () => {
    const tom = await add("Tom");
    const orla = await add("Orla", { as: "child", of: tom });
    const admin = await t.addAccount({ email: "admin@example.com", name: "Ann", role: "admin" });
    const ann = t.browser();
    await ann.signInAs(admin.id);
    await ann.mutate("tree.setLocked", { id: tom, locked: true });
    expect(
      (await nora.mutate("tree.removeParentLink", { parentId: tom, childId: orla })).status,
    ).toBe(403);
    expect(
      (await ann.mutate("tree.removeParentLink", { parentId: tom, childId: orla })).status,
    ).toBe(200);
    expect((await nora.query("tree.history")).data[0].summary).toBe(
      "removed the link from the parent Tom Kelly to Orla Kelly",
    );
  });
});
