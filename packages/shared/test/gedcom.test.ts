import { describe, expect, it } from "vitest";
import { readGedcom, readGedcomDate, writeGedcom, writeGedcomDate } from "../src/gedcom.ts";
import type { TreeData, TreePerson } from "../src/lifeline.ts";

const FILE = `0 HEAD
1 SOUR Ancestry.com Family Trees
1 CHAR UTF-8
0 @I1@ INDI
1 NAME Margaret Mary /Daly/
2 GIVN Margaret Mary
2 SURN Daly
2 NICK Peg
1 NAME Margaret /Brennan/
2 TYPE married
1 SEX F
1 BIRT
2 DATE 16 JAN 1937
2 PLAC Dingle, County Kerry,
3 CONC  Ireland
1 FAMS @F1@
1 FAMC @F2@
0 @I2@ INDI
1 NAME Michael /Brennan/
1 SEX M
1 BIRT
2 DATE ABT 1935
1 DEAT
2 DATE BET 1 MAR 2001 AND 3 MAR 2001
2 PLAC Tralee
1 FAMS @F1@
0 @I3@ INDI
1 NAME Seán /Brennan/
1 SEX M
1 BIRT
2 DATE 1961
1 FAMC @F1@
0 @I4@ INDI
1 NAME /Daly/
1 BIRT
2 DATE 1905
1 FAMS @F2@
0 @I5@ INDI
1 NAME Nora /Brennan/
1 FAMC @F1@
2 PEDI adopted
0 @I6@ INDI
1 NAME Kit /Sayers/
1 FAMS @F2@
0 @F1@ FAM
1 HUSB @I2@
1 WIFE @I1@
1 CHIL @I3@
1 CHIL @I5@
1 MARR
2 DATE 4 JUN 1960
0 @F2@ FAM
1 HUSB @I4@
1 WIFE @I6@
1 CHIL @I1@
0 TRLR
`;

describe("GEDCOM dates", () => {
  it("reads full dates, incomplete dates and dates with a word before them", () => {
    expect(readGedcomDate("14 MAR 1902")).toBe("1902-03-14");
    expect(readGedcomDate("mar 1902")).toBe("1902-03");
    expect(readGedcomDate("1902")).toBe("1902");
    expect(readGedcomDate("ABT 1902")).toBe("1902");
    expect(readGedcomDate("BEF 3 SEP 1888")).toBe("1888-09-03");
    expect(readGedcomDate("BET 1900 AND 1905")).toBe("1900");
    expect(readGedcomDate("31 FEB 1900")).toBe("1900-02");
    expect(readGedcomDate("14 MAR")).toBeNull();
    expect(readGedcomDate("")).toBeNull();
  });

  it("writes the dates of the site", () => {
    expect(writeGedcomDate("1902-03-04")).toBe("4 MAR 1902");
    expect(writeGedcomDate("1902-03")).toBe("MAR 1902");
    expect(writeGedcomDate("1902")).toBe("1902");
  });
});

describe("reading a GEDCOM file", () => {
  const tree = readGedcom(FILE, 2026);
  const person = (ref: string) => tree.people.find((one) => one.ref === ref);

  it("reads the names, the sex, the birth and the death", () => {
    expect(person("I1")).toEqual({
      ref: "I1",
      givenName: "Margaret Mary",
      familyName: "Brennan",
      birthFamilyName: "Daly",
      knownAs: "Peg",
      sex: "female",
      birthDate: "1937-01-16",
      birthPlace: "Dingle, County Kerry, Ireland",
      deathDate: null,
      deathPlace: null,
      isLiving: true,
    });
    expect(person("I2")).toMatchObject({
      givenName: "Michael",
      birthDate: "1935",
      deathDate: "2001-03-01",
      deathPlace: "Tralee",
      isLiving: false,
    });
  });

  it("names a person with no first name, and counts those people", () => {
    expect(person("I4")).toMatchObject({ givenName: "Unknown", familyName: "Daly" });
    expect(tree.noName).toBe(1);
  });

  it("does not show as living a person whose dates show a long time", () => {
    // Born in 1905, with no death in the file.
    expect(person("I4")?.isLiving).toBe(false);
    // No birth date, but a child who was born in 1937.
    expect(person("I6")?.isLiving).toBe(false);
    // No dates at all: the file gives no reason.
    expect(person("I5")?.isLiving).toBe(true);
  });

  it("reads the parents and the couples", () => {
    expect(tree.parentLinks).toEqual(
      expect.arrayContaining([
        { parentRef: "I2", childRef: "I3", kind: "birth" },
        { parentRef: "I1", childRef: "I3", kind: "birth" },
        { parentRef: "I1", childRef: "I5", kind: "adoptive" },
        { parentRef: "I4", childRef: "I1", kind: "birth" },
      ]),
    );
    expect(tree.parentLinks).toHaveLength(6);
    expect(tree.partnerships).toEqual([
      { aRef: "I2", bRef: "I1", kind: "married", startDate: "1960-06-04", endDate: null },
      { aRef: "I4", bRef: "I6", kind: "partners", startDate: null, endDate: null },
    ]);
  });

  it("refuses a text that is not a GEDCOM file", () => {
    expect(() => readGedcom("Dear family,\nhere is the tree.", 2026)).toThrow(/not a GEDCOM/);
    expect(() => readGedcom("0 HEAD\n0 TRLR\n", 2026)).toThrow(/not a GEDCOM/);
  });
});

describe("writing a GEDCOM file", () => {
  const one = (id: string, more: Partial<TreePerson>): TreePerson => ({
    id,
    givenName: id,
    familyName: "Daly",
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
  const TREE: TreeData = {
    people: [
      one("peg", {
        sex: "female",
        familyName: "Brennan",
        birthFamilyName: "Daly",
        knownAs: "Peg",
        birthDate: "1937-01-16",
        birthPlace: "Dingle",
      }),
      one("mick", { sex: "male", familyName: "Brennan", isLiving: false }),
      one("sean", { sex: "male", familyName: "Brennan", birthDate: "1961" }),
      one("rose", { sex: "female" }),
      one("tom", { sex: "male", isLiving: false, deathDate: "1970-02" }),
    ],
    parentLinks: [
      { parentId: "peg", childId: "sean", kind: "birth" },
      { parentId: "mick", childId: "sean", kind: "birth" },
      { parentId: "rose", childId: "sean", kind: "step" },
      { parentId: "tom", childId: "peg", kind: "birth" },
    ],
    partnerships: [
      {
        id: "x",
        personAId: "mick",
        personBId: "peg",
        kind: "married",
        startDate: "1960-06-04",
        endDate: null,
      },
    ],
  };
  const text = writeGedcom(TREE, "Test");

  it("writes a file that the reader reads back to the same tree", () => {
    const back = readGedcom(text, 2026);
    const ref = (id: string) => `I${TREE.people.findIndex((person) => person.id === id) + 1}`;
    expect(back.people.map(({ ref: _ref, ...fields }) => fields)).toEqual(
      TREE.people.map(({ id: _id, ...fields }) => fields),
    );
    expect(back.parentLinks).toHaveLength(4);
    expect(back.parentLinks).toEqual(
      expect.arrayContaining([
        { parentRef: ref("peg"), childRef: ref("sean"), kind: "birth" },
        { parentRef: ref("rose"), childRef: ref("sean"), kind: "step" },
        { parentRef: ref("tom"), childRef: ref("peg"), kind: "birth" },
      ]),
    );
    expect(back.partnerships).toEqual([
      {
        aRef: ref("mick"),
        bRef: ref("peg"),
        kind: "married",
        startDate: "1960-06-04",
        endDate: null,
      },
    ]);
  });

  it("writes the lines that other programs read", () => {
    expect(text).toContain("0 HEAD\n1 SOUR Test\n1 GEDC\n2 VERS 5.5.1");
    expect(text).toContain("1 NAME peg /Brennan/");
    expect(text).toContain("2 DATE 16 JAN 1937");
    // A person who died at a date that the family does not know.
    expect(text).toContain("1 DEAT Y");
    expect(text).toContain("1 MARR\n2 DATE 4 JUN 1960");
    expect(text.endsWith("0 TRLR\n")).toBe(true);
  });
});
