import type { TreeData, TreePerson } from "@app/shared";
import { describe, expect, it } from "vitest";
import { isTreePath } from "../src/features/tree/TreePages.tsx";
import { namesOf, peopleFound, peopleNamed, whoWords } from "../src/features/you/who.ts";

const person = (id: string, fields: Partial<TreePerson>): TreePerson => ({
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
  ...fields,
});

const people = [
  person("sean", { givenName: "Seán", familyName: "McKinney", birthDate: "1961" }),
  person("sean2", { givenName: "Seán", familyName: "McKinney", birthDate: "1995-03" }),
  person("old", { givenName: "Seán", familyName: "McKinney", birthDate: "1880", isLiving: false }),
  person("sean3", { givenName: "Sean", familyName: "Daly", birthDate: "1970" }),
  person("brigid", { givenName: "Brigid", familyName: "McKinney", birthFamilyName: "Walsh" }),
  person("kit", { givenName: "Catherine", familyName: "Daly", knownAs: "Kit Daly" }),
];
const ids = (list: readonly TreePerson[]) => list.map((one) => one.id);

describe("the people who can be a member", () => {
  it("finds the living people with the first name and the family name", () => {
    // The accents and the capital letters do not count. The youngest person is first.
    expect(ids(peopleNamed("sean mckinney", people))).toEqual(["sean2", "sean"]);
    expect(ids(peopleNamed("  Seán   McKinney ", people))).toEqual(["sean2", "sean"]);
  });

  it("knows the family name at birth and the name that the family uses", () => {
    expect(ids(peopleNamed("Brigid Walsh", people))).toEqual(["brigid"]);
    expect(ids(peopleNamed("Kit Daly", people))).toEqual(["kit"]);
    expect(ids(peopleNamed("Catherine Daly", people))).toEqual(["kit"]);
  });

  it("gives the people with the first name when no person has the two names", () => {
    expect(ids(peopleNamed("Sean", people))).toEqual(["sean2", "sean3", "sean"]);
    expect(ids(peopleNamed("Sean Murphy", people))).toEqual(["sean2", "sean3", "sean"]);
    expect(peopleNamed("Dev Member", people)).toEqual([]);
    expect(peopleNamed("", people)).toEqual([]);
  });

  it("finds a person from a part of a name", () => {
    expect(ids(peopleFound("mck", people))).toEqual(["sean2", "sean", "brigid"]);
    expect(ids(peopleFound("séan dal", people))).toEqual(["sean3"]);
    expect(peopleFound("s", people)).toEqual([]);
    expect(peopleFound("zz", people)).toEqual([]);
  });
});

describe("the words for a person in the list", () => {
  it("has the year of birth and the parents", () => {
    const tree: TreeData = {
      people,
      parentLinks: [
        { parentId: "sean", childId: "sean2", kind: "birth" },
        { parentId: "brigid", childId: "sean2", kind: "birth" },
      ],
      partnerships: [],
    };
    const [older, younger] = [people[0], people[1]];
    if (older === undefined || younger === undefined) {
      throw new Error("The test has no people.");
    }
    expect(whoWords(tree, younger)).toBe("Born\u00a01995. Child of Seán and Brigid");
    expect(whoWords(tree, older)).toBe("Born\u00a01961");
  });
});

describe("the names of a member for a new person", () => {
  it("takes the last word as the family name", () => {
    expect(namesOf("Nora McKinney")).toEqual({ givenName: "Nora", familyName: "McKinney" });
    expect(namesOf(" Mary  Kate O'Brien ")).toEqual({
      givenName: "Mary Kate",
      familyName: "O'Brien",
    });
    expect(namesOf("Nora")).toEqual({ givenName: "Nora", familyName: "" });
  });

  it("has an address for the form", () => {
    expect(isTreePath("/tree/add/me")).toBe(true);
  });
});
