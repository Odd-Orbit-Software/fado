import { describe, expect, it } from "vitest";
import { buildKinGraph, describeKinship, findKinship, type Sex } from "../src/kinship.ts";

/*
 * The test family. "+" joins partners. Each line below a couple lists their children.
 *
 *   brigid + thomas                         (the oldest generation)
 *     mary + john          peter + anna
 *       me + ciara           una + liam
 *         saoirse              finn
 *       eoin
 *   mary + frank (her second partner)
 *       dara
 *   ciara's parents: paul + rose. ciara's brother: niall.
 */
const couples: [string, string][] = [
  ["brigid", "thomas"],
  ["mary", "john"],
  ["peter", "anna"],
  ["me", "ciara"],
  ["una", "liam"],
  ["mary", "frank"],
  ["paul", "rose"],
];
const children: [string[], string[]][] = [
  [
    ["brigid", "thomas"],
    ["mary", "peter"],
  ],
  [
    ["mary", "john"],
    ["me", "eoin"],
  ],
  [["mary", "frank"], ["dara"]],
  [["peter", "anna"], ["una"]],
  [["me", "ciara"], ["saoirse"]],
  [["una", "liam"], ["finn"]],
  [
    ["paul", "rose"],
    ["ciara", "niall"],
  ],
];
const graph = buildKinGraph({
  partnerships: couples.map(([personAId, personBId]) => ({ personAId, personBId })),
  parentLinks: children.flatMap(([parents, kids]) =>
    parents.flatMap((parentId) => kids.map((childId) => ({ parentId, childId }))),
  ),
});

const words = (other: string, sex: Sex | null = null, viewer = "me") => {
  const kinship = findKinship(graph, viewer, other);
  return kinship === null ? null : describeKinship(kinship, sex);
};

describe("relations by descent", () => {
  it.each([
    ["me", null, "you"],
    ["mary", "female", "mother"],
    ["john", "male", "father"],
    ["john", null, "parent"],
    ["brigid", "female", "grandmother"],
    ["saoirse", "female", "daughter"],
    ["eoin", "male", "brother"],
    ["peter", "male", "uncle"],
    ["peter", null, "aunt or uncle"],
    ["una", "female", "first cousin"],
    ["finn", "male", "first cousin once removed"],
  ] as const)("describes %s (%s) as %s", (other, sex, expected) => {
    expect(words(other, sex)).toBe(expected);
  });

  it("describes the same link from the other end", () => {
    expect(words("me", "male", "saoirse")).toBe("father");
    expect(words("me", "male", "peter")).toBe("nephew");
    expect(words("saoirse", "female", "brigid")).toBe("great-granddaughter");
    expect(words("brigid", "female", "saoirse")).toBe("great-grandmother");
    expect(words("saoirse", "female", "peter")).toBe("great-niece");
    expect(words("peter", "male", "saoirse")).toBe("great-uncle");
    expect(words("saoirse", "female", "finn")).toBe("second cousin");
  });

  it("calls siblings with one shared parent half-siblings when the other parents differ", () => {
    expect(words("dara", "female")).toBe("half-sister");
  });

  it("does not call siblings half-siblings when the tree has one parent only", () => {
    const small = buildKinGraph({
      partnerships: [],
      parentLinks: [
        { parentId: "mam", childId: "a" },
        { parentId: "mam", childId: "b" },
      ],
    });
    const kinship = findKinship(small, "a", "b");
    expect(kinship && describeKinship(kinship, "male")).toBe("brother");
  });

  it("counts many generations", () => {
    const chain = buildKinGraph({
      partnerships: [],
      parentLinks: [1, 2, 3, 4, 5, 6].map((n) => ({ parentId: `g${n}`, childId: `g${n - 1}` })),
    });
    const describeFrom = (other: string) => {
      const kinship = findKinship(chain, "g0", other);
      return kinship && describeKinship(kinship, "female");
    };
    expect(describeFrom("g3")).toBe("great-grandmother");
    expect(describeFrom("g5")).toBe("great-great-great-grandmother");
    expect(describeFrom("g6")).toBe("4× great-grandmother");
  });
});

describe("relations by partnership", () => {
  it.each([
    ["ciara", "female", "partner"],
    ["rose", "female", "mother-in-law"],
    ["niall", "male", "brother-in-law"],
    ["frank", "male", "stepfather"],
    ["anna", "female", "aunt by marriage"],
    ["liam", "male", "partner of your first cousin"],
  ] as const)("describes %s (%s) as %s", (other, sex, expected) => {
    expect(words(other, sex)).toBe(expected);
  });

  it("describes the partner of a child and the child of a partner", () => {
    expect(words("ciara", "female", "mary")).toBe("daughter-in-law");
    expect(words("me", "male", "frank")).toBe("stepson");
  });
});

describe("no relation", () => {
  it("gives null for two people that the tree does not connect", () => {
    expect(words("rose", "female", "brigid")).toBeNull();
  });

  it("does not loop when bad data makes a person their own ancestor", () => {
    const loop = buildKinGraph({
      partnerships: [],
      parentLinks: [
        { parentId: "a", childId: "b" },
        { parentId: "b", childId: "a" },
      ],
    });
    expect(findKinship(loop, "a", "c")).toBeNull();
  });
});
