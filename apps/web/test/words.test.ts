import { buildKinGraph, type LifeEvent, type TreePerson } from "@app/shared";
import { describe, expect, it } from "vitest";
import { dateWords, eventWords, kinWords, lifeYears } from "../src/features/people/words.ts";

const person = (id: string, more: Partial<TreePerson> = {}): TreePerson => ({
  id,
  givenName: id,
  familyName: null,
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

describe("dateWords", () => {
  it("writes a date that can be incomplete", () => {
    expect(dateWords("1937")).toBe("1937");
    expect(dateWords("1937-01")).toBe("January 1937");
    expect(dateWords("1937-01-06")).toBe("6 January 1937");
  });
});

describe("lifeYears", () => {
  it("gives the years that the tree knows", () => {
    expect(lifeYears(person("a", { birthDate: "1910-05-02", deathDate: "1971" }))).toBe(
      "1910\u00a0to\u00a01971",
    );
    expect(lifeYears(person("a", { birthDate: "1937" }))).toBe("Born\u00a01937");
    expect(lifeYears(person("a", { deathDate: "1960", isLiving: false }))).toBe("Died\u00a01960");
    expect(lifeYears(person("a"))).toBe("");
  });
});

describe("kinWords", () => {
  const graph = buildKinGraph({
    parentLinks: [{ parentId: "Kit", childId: "Peg" }],
    partnerships: [],
  });

  it("names a person from where the member is on the tree", () => {
    expect(kinWords(graph, "Peg", person("Kit", { sex: "female" }))).toBe("Your mother");
    expect(kinWords(graph, "Peg", person("Peg"))).toBe("You");
  });

  it("gives null for a member who is not on the tree, and for a person with no relation", () => {
    expect(kinWords(graph, null, person("Kit"))).toBeNull();
    expect(kinWords(graph, "Peg", person("Ned"))).toBeNull();
  });
});

describe("eventWords", () => {
  const peg = person("Peg", { birthPlace: "Dingle" });
  const event = (kind: LifeEvent["kind"], other: TreePerson, more: Partial<LifeEvent> = {}) =>
    eventWords({ year: 1950, age: 13, kind, other, ...more }, peg);

  it("shows the words of a member for a date that the member added", () => {
    const own = (text: string) =>
      event("own", peg, { milestone: { id: "d1", personId: "Peg", date: "1950", text } });
    expect(own("Moved to Dublin")).toBe("Moved to Dublin.");
    expect(own("Moved to Dublin!")).toBe("Moved to Dublin!");
    expect(own("Finished college.")).toBe("Finished college.");
  });

  it("writes one sentence for each kind of event", () => {
    expect(event("born", peg)).toBe("Peg is born in Dingle.");
    expect(event("died", peg)).toBe("Peg dies.");
    expect(event("siblingBorn", person("Una", { sex: "female" }))).toBe("A sister, Una, is born.");
    expect(event("partnered", person("Joe"), { partnership: "married" })).toBe(
      "Peg and Joe marry.",
    );
    expect(event("partnered", person("Joe"), { partnership: "partners" })).toBe(
      "Peg and Joe become partners.",
    );
    expect(event("childBorn", person("Sam"))).toBe("A child, Sam, is born.");
    expect(event("grandchildBorn", person("Nora", { sex: "female" }))).toBe(
      "A granddaughter, Nora, is born.",
    );
    expect(event("parentDied", person("Tom", { sex: "male" }))).toBe(
      "Tom, the father of Peg, dies.",
    );
    expect(event("partnerDied", person("Joe", { sex: "male" }))).toBe(
      "Joe, the husband of Peg, dies.",
    );
  });

  it("uses the name that the family uses", () => {
    expect(event("parentDied", person("Catherine", { knownAs: "Nana Kit", sex: "female" }))).toBe(
      "Nana Kit, the mother of Peg, dies.",
    );
  });
});
