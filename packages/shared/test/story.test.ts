import { describe, expect, it } from "vitest";
import {
  findNames,
  namesOf,
  storyExcerpt,
  storyFieldsSchema,
  storyParagraphs,
  storyPeople,
} from "../src/story.ts";

const PEG = "00000000-0000-4000-8000-000000000001";
const MICK = "00000000-0000-4000-8000-000000000002";
const OLD_MICK = "00000000-0000-4000-8000-000000000003";
const ROSE = "00000000-0000-4000-8000-000000000004";
const JOE = "00000000-0000-4000-8000-000000000005";

const person = (
  id: string,
  givenName: string,
  familyName: string,
  born: string | null,
  more: { knownAs?: string; birthFamilyName?: string; died?: string; sex?: "female" | "male" } = {},
) => ({
  id,
  sex: more.sex ?? null,
  givenName,
  familyName,
  birthFamilyName: more.birthFamilyName ?? null,
  knownAs: more.knownAs ?? null,
  birthDate: born,
  deathDate: more.died ?? null,
  isLiving: more.died === undefined,
});

const PEOPLE = [
  person(PEG, "Margaret", "Daly", "1937", {
    knownAs: "Peg",
    birthFamilyName: "McKinney",
    sex: "female",
  }),
  person(MICK, "Mick", "Daly", "1935", { sex: "male" }),
  person(OLD_MICK, "Mick", "McKinney", "1880", { died: "1951", sex: "male" }),
  person(ROSE, "Rose", "Walsh", "1962", { sex: "female" }),
  person(JOE, "Joe", "McKinney", "1940", { sex: "male" }),
];
/** Rose is the daughter of Peg and Mick. Old Mick is the father of Peg and of Joe. */
const TREE = {
  people: PEOPLE,
  parentLinks: [
    { parentId: PEG, childId: ROSE },
    { parentId: MICK, childId: ROSE },
    { parentId: OLD_MICK, childId: PEG },
    { parentId: OLD_MICK, childId: JOE },
  ],
  partnerships: [{ personAId: PEG, personBId: MICK }],
};
const ask = (one: Parameters<typeof findNames>[0], writerId: string | null = null) =>
  findNames(one, TREE, writerId).map(({ name, people }) => ({ name, people }));

const story = (body: string, more: Partial<Parameters<typeof findNames>[0]> = {}) => ({
  body,
  date: "1976-08",
  mentions: [],
  alsoPeople: [],
  ignoredNames: [],
  ...more,
});

describe("storyParagraphs", () => {
  it("divides the text at each empty line", () => {
    const paragraphs = storyParagraphs("One.\nStill one.\n\n \nTwo.\r\n\r\nThree.\n", []);
    expect(paragraphs.map((one) => one.parts[0]?.text)).toEqual([
      "One.\nStill one.",
      "Two.",
      "Three.",
    ]);
  });

  it("makes a link of each name that a member linked", () => {
    const [first, second] = storyParagraphs("Peg ran. Peg's hat fell.\n\nMick laughed at Peg.", [
      { name: "Peg", personId: PEG },
      { name: "Mick", personId: MICK },
    ]);
    expect(first?.parts).toEqual([
      { text: "Peg", personId: PEG },
      { text: " ran. ", personId: null },
      { text: "Peg", personId: PEG },
      { text: "'s hat fell.", personId: null },
    ]);
    expect(first?.people).toEqual([PEG]);
    expect(second?.people).toEqual([MICK, PEG]);
  });

  it("does not link a part of a longer word", () => {
    const [only] = storyParagraphs("Peggy and the pegs. Rosemary. Éamon and amon.", [
      { name: "Peg", personId: PEG },
      { name: "Rose", personId: ROSE },
      { name: "amon", personId: MICK },
    ]);
    expect(only?.people).toEqual([MICK]);
    expect(only?.parts.filter((part) => part.personId !== null)).toEqual([
      { text: "amon", personId: MICK },
    ]);
  });

  it("gives the long name to its person when a short name is inside it", () => {
    const [only] = storyParagraphs("Mick McKinney built it. Mick painted it.", [
      { name: "Mick", personId: MICK },
      { name: "Mick McKinney", personId: OLD_MICK },
    ]);
    expect(only?.parts.filter((part) => part.personId !== null)).toEqual([
      { text: "Mick McKinney", personId: OLD_MICK },
      { text: "Mick", personId: MICK },
    ]);
  });
});

describe("storyPeople", () => {
  it("lists each person one time, the people of the text first", () => {
    expect(
      storyPeople({
        body: "Mick and Peg. Then Mick.",
        mentions: [
          { name: "Peg", personId: PEG },
          { name: "Mick", personId: MICK },
          { name: "Old Mick", personId: OLD_MICK },
        ],
        alsoPeople: [ROSE, PEG],
      }),
    ).toEqual([MICK, PEG, OLD_MICK, ROSE]);
  });
});

describe("storyExcerpt", () => {
  it("keeps a short text", () => {
    expect(storyExcerpt("A short\n\nstory.")).toBe("A short story.");
  });

  it("stops a long text at the end of a word", () => {
    const text = "The summer the hay shed burned, we were all at the bog and nobody saw the smoke.";
    expect(storyExcerpt(text, 40)).toBe("The summer the hay shed burned, we were…");
  });
});

describe("namesOf", () => {
  it("gives the names that a story can use", () => {
    expect(namesOf(PEOPLE[0] as (typeof PEOPLE)[0])).toEqual([
      "Peg",
      "Peg Daly",
      "Peg McKinney",
      "Margaret",
      "Margaret Daly",
      "Margaret McKinney",
    ]);
  });
});

describe("findNames", () => {
  it("asks about each name of the tree that is in the text", () => {
    const questions = ask(story("Peg and Rose went to the fair. Peg won."));
    expect(questions).toEqual([
      { name: "Peg", people: [PEG] },
      { name: "Rose", people: [ROSE] },
    ]);
  });

  it("puts the person who was alive in the year of the story first", () => {
    expect(ask(story("Mick lit the lamp."))).toEqual([{ name: "Mick", people: [MICK, OLD_MICK] }]);
    expect(ask(story("Mick lit the lamp.", { date: "1921" }))).toEqual([
      { name: "Mick", people: [OLD_MICK, MICK] },
    ]);
  });

  it("puts a person who is already in the story first", () => {
    const questions = ask(
      story("Mick McKinney built it. Mick painted it.", {
        mentions: [{ name: "Mick McKinney", personId: OLD_MICK }],
      }),
    );
    expect(questions).toEqual([{ name: "Mick", people: [OLD_MICK, MICK] }]);
  });

  it("asks about the long name, not about the short name inside it", () => {
    expect(ask(story("Peg Daly sang."))).toEqual([{ name: "Peg Daly", people: [PEG] }]);
  });

  it("does not ask about a name with a link or a name that the member ignored", () => {
    const questions = ask(
      story("Peg picked a rose for Rose. Mick slept.", {
        mentions: [{ name: "Peg", personId: PEG }],
        ignoredNames: ["Rose"],
      }),
    );
    expect(questions.map((one) => one.name)).toEqual(["Mick"]);
  });

  it("does not ask about a word with a small first letter", () => {
    expect(ask(story("She picked a rose."))).toEqual([]);
  });
});

describe("storyFieldsSchema", () => {
  it("needs a title and a text", () => {
    const fields = {
      title: " ",
      date: null,
      body: "",
      mentions: [],
      alsoPeople: [],
      ignoredNames: [],
    };
    expect(storyFieldsSchema.safeParse(fields).success).toBe(false);
    expect(
      storyFieldsSchema.safeParse({ ...fields, title: "The fair", body: "We went." }).success,
    ).toBe(true);
  });
});

describe("the words for the relatives of the writer", () => {
  const text = (body: string, more: Partial<Parameters<typeof findNames>[0]> = {}) =>
    story(body, { date: "1976", ...more });

  it("asks about the parents and the grandparents of the writer", () => {
    expect(ask(text("Mam and Dad went to town. Grandad stayed at home."), ROSE)).toEqual([
      { name: "Mam", people: [PEG] },
      { name: "Dad", people: [MICK] },
      { name: "Grandad", people: [OLD_MICK] },
    ]);
  });

  it("asks nothing when the writer is not on the tree, or has no such relative", () => {
    expect(ask(text("Mam and Dad went to town."))).toEqual([]);
    expect(ask(text("Mam and Dad went to town."), OLD_MICK)).toEqual([]);
    // Old Mick is the grandfather of Rose, not the great-grandfather.
    expect(ask(text("Great-Grandad had a boat. Granny had a shop."), ROSE)).toEqual([]);
  });

  it("makes one question of a word with a capital letter and with a small letter", () => {
    const [mam] = findNames(text("Then mam said no. Mam was right."), TREE, ROSE);
    expect(mam).toEqual({ name: "mam", otherNames: ["Mam"], people: [PEG], isKin: true });
    expect(
      ask(text("Then mam said no.", { mentions: [{ name: "mam", personId: PEG }] }), ROSE),
    ).toEqual([]);
    expect(ask(text("Mammy said no.", { ignoredNames: ["Mammy"] }), ROSE)).toEqual([]);
    // The mam of Tom is not the mam of the writer: an answer for "Mam" is not for that word.
    const [other] = findNames(text("Mam said no. Tom's mam said yes."), TREE, ROSE);
    expect(other).toMatchObject({ name: "Mam", otherNames: [] });
  });

  it("does not ask about the relative of a different person", () => {
    expect(
      ask(text("Tom came with his dad. Anne's mam was there, and a daughter of hers."), ROSE),
    ).toEqual([]);
    expect(ask(text("Father Murphy said the Mass."), ROSE)).toEqual([]);
    expect(ask(text("Father said the rosary."), ROSE)).toEqual([
      { name: "Father", people: [MICK] },
    ]);
  });

  it("asks about the other relatives after “my” or “our”", () => {
    expect(ask(text("I went with my daughter. The brother of the priest came."), PEG)).toEqual([
      { name: "my daughter", people: [ROSE] },
    ]);
    expect(ask(text("My little brother and my husband were there."), PEG)).toEqual([
      { name: "My little brother", people: [JOE] },
      { name: "my husband", people: [MICK] },
    ]);
    expect(ask(text("Our uncle had a van. Uncle drove us."), ROSE)).toEqual([
      { name: "uncle", people: [JOE] },
    ]);
    expect(ask(text("My cousin and my niece came."), ROSE)).toEqual([]);
    expect(ask(text("My niece came with my sister."), JOE)).toEqual([
      { name: "My niece", people: [ROSE] },
      { name: "my sister", people: [PEG] },
    ]);
  });

  it("knows the relatives by marriage", () => {
    expect(ask(text("My father-in-law and my brother-in-law came."), MICK)).toEqual([
      { name: "father-in-law", people: [OLD_MICK] },
      { name: "my brother-in-law", people: [JOE] },
    ]);
    // Mick has no mother-in-law on the tree, and "mother" is then not his mother.
    expect(ask(text("My mother-in-law came."), MICK)).toEqual([]);
  });

  it("reads a title and a name as the name", () => {
    expect(ask(text("Uncle Joe and Granny Peg came. Grandad Mick was late."), ROSE)).toEqual([
      { name: "Uncle Joe", people: [JOE] },
      { name: "Granny Peg", people: [PEG] },
      { name: "Grandad Mick", people: [MICK, OLD_MICK] },
    ]);
  });
});
