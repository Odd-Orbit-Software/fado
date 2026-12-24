import { describe, expect, it } from "vitest";
import {
  generationsOf,
  lifeEventKey,
  lifeEvents,
  lifeOf,
  relativesOf,
  type TreeData,
  type TreePerson,
} from "../src/lifeline.ts";

const person = (
  id: string,
  birthDate: string | null,
  more: Partial<TreePerson> = {},
): TreePerson => ({
  id,
  givenName: id,
  familyName: null,
  birthFamilyName: null,
  knownAs: null,
  sex: null,
  birthDate,
  birthPlace: null,
  deathDate: null,
  deathPlace: null,
  isLiving: true,
  ...more,
});
const birth = (parentId: string, childId: string) => ({
  parentId,
  childId,
  kind: "birth" as const,
});

/** Kit and Tom have Peg and Una. Peg and Joe have Sean. Sean has Aoife. Tom and Bea have Ned. */
const tree: TreeData = {
  people: [
    person("kit", "1910-05-02", { deathDate: "1971-03-09", isLiving: false }),
    person("tom", "1908", { deathDate: "1960", isLiving: false }),
    person("peg", "1937-01-16"),
    person("una", "1940-07-01"),
    person("joe", "1935-02-02", { deathDate: "2001-11-30", isLiving: false }),
    person("sean", "1961-08-03"),
    person("aoife", "2019-02-15"),
    person("bea", "1912"),
    person("ned", "1950"),
  ],
  parentLinks: [
    birth("kit", "peg"),
    birth("tom", "peg"),
    birth("kit", "una"),
    birth("tom", "una"),
    birth("peg", "sean"),
    birth("joe", "sean"),
    birth("sean", "aoife"),
    birth("tom", "ned"),
    birth("bea", "ned"),
  ],
  partnerships: [
    {
      id: "1",
      personAId: "kit",
      personBId: "tom",
      kind: "married",
      startDate: "1934",
      endDate: null,
    },
    {
      id: "2",
      personAId: "joe",
      personBId: "peg",
      kind: "married",
      startDate: "1959-06-20",
      endDate: null,
    },
  ],
};
const today = { year: 2027, month: 1, day: 8 };

describe("lifeOf", () => {
  it("counts the full years of a living person", () => {
    expect(lifeOf(person("a", "1937-01-16"), today)).toEqual({
      birthYear: 1937,
      endYear: 2027,
      rings: 89,
    });
    expect(lifeOf(person("a", "1937-01-08"), today)?.rings).toBe(90);
    expect(lifeOf(person("a", "1937"), today)?.rings).toBe(90);
  });

  it("counts to the death of a person who died", () => {
    const kit = person("kit", "1910-05-02", { deathDate: "1971-03-09", isLiving: false });
    expect(lifeOf(kit, today)).toEqual({ birthYear: 1910, endYear: 1971, rings: 60 });
  });

  it("gives null when the tree does not know the length of the life", () => {
    expect(lifeOf(person("a", null), today)).toBeNull();
    expect(lifeOf(person("a", "1900", { isLiving: false }), today)).toBeNull();
    expect(lifeOf(person("a", "2030-01-01"), today)).toBeNull();
  });
});

describe("relativesOf", () => {
  it("finds the close family, the oldest first", () => {
    const family = relativesOf(tree, "peg");
    expect(family.parents.map((one) => one.person.id)).toEqual(["tom", "kit"]);
    expect(family.partners.map((one) => one.person.id)).toEqual(["joe"]);
    expect(family.children.map((one) => one.person.id)).toEqual(["sean"]);
    expect(family.siblings).toEqual([
      { person: tree.people[3], half: false },
      { person: tree.people[8], half: true },
    ]);
  });
});

describe("lifeEvents", () => {
  it("lists what happened in a life, the oldest event first", () => {
    const events = lifeEvents(tree, "peg", today).map(
      (event) => `${event.year} ${event.kind} ${event.other.id}`,
    );
    expect(events).toEqual([
      "1937 born peg",
      "1940 siblingBorn una",
      "1950 siblingBorn ned",
      "1959 partnered joe",
      "1960 parentDied tom",
      "1961 childBorn sean",
      "1971 parentDied kit",
      "2001 partnerDied joe",
      "2019 grandchildBorn aoife",
    ]);
  });

  it("gives the age in the year of the event, and stops at the end of the life", () => {
    const events = lifeEvents(tree, "kit", today);
    expect(events.find((event) => event.kind === "childBorn")?.age).toBe(27);
    expect(events.at(-1)?.kind).toBe("died");
    expect(events.some((event) => event.other.id === "aoife")).toBe(false);
  });

  it("gives no events for a person with no year of birth", () => {
    expect(lifeEvents({ ...tree, people: [person("x", null)] }, "x", today)).toEqual([]);
  });

  it("has the dates that members added, in the order of the dates", () => {
    const milestones = [
      { id: "m2", personId: "peg", date: "1959-11", text: "Moved to Tralee" },
      { id: "m1", personId: "peg", date: "1959-02-01", text: "Left the creamery" },
      { id: "m3", personId: "peg", date: "1955", text: "Finished school" },
      { id: "m4", personId: "una", date: "1960", text: "Went to Boston" },
    ];
    const events = lifeEvents({ ...tree, milestones }, "peg", today)
      .filter((event) => event.year >= 1955 && event.year <= 1960)
      .map((event) => `${event.year} ${event.kind} ${event.milestone?.text ?? event.other.id}`);
    expect(events).toEqual([
      "1955 own Finished school",
      "1959 partnered joe",
      "1959 own Left the creamery",
      "1959 own Moved to Tralee",
      "1960 parentDied tom",
    ]);
    expect(
      lifeEvents({ ...tree, milestones }, "peg", today).find((one) => one.kind === "own")?.age,
    ).toBe(18);
    const keys = lifeEvents({ ...tree, milestones }, "peg", today).map(lifeEventKey);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("shows an added date also when the tree has no year of birth", () => {
    const milestones = [{ id: "m1", personId: "x", date: "1930", text: "Went to America" }];
    const events = lifeEvents({ ...tree, people: [person("x", null)], milestones }, "x", today);
    expect(events).toMatchObject([
      { year: 1930, kind: "own", milestone: { text: "Went to America" } },
    ]);
  });
});

describe("generationsOf", () => {
  it("puts a child after its parents and two partners in the same generation", () => {
    const generation = generationsOf(tree);
    expect(generation.get("kit")).toBe(0);
    expect(generation.get("bea")).toBe(0);
    expect(generation.get("peg")).toBe(1);
    expect(generation.get("joe")).toBe(1);
    expect(generation.get("sean")).toBe(2);
    expect(generation.get("aoife")).toBe(3);
  });

  it("stops on a tree with a loop", () => {
    const loop: TreeData = {
      people: [person("a", null), person("b", null)],
      parentLinks: [birth("a", "b"), birth("b", "a")],
      partnerships: [],
    };
    expect(generationsOf(loop).size).toBe(2);
  });
});
