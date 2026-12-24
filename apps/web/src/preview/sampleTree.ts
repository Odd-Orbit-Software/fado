import type { TreeData, TreePerson } from "@app/shared";
import type { PersonFileView } from "../features/people/PersonMedia.tsx";
import peg from "./samples/peg.webp";

const person = (
  id: string,
  givenName: string,
  familyName: string,
  sex: "female" | "male",
  birthDate: string,
  more: Partial<TreePerson> = {},
): TreePerson => ({
  id,
  givenName,
  familyName,
  birthFamilyName: null,
  knownAs: null,
  sex,
  birthDate,
  birthPlace: null,
  deathDate: null,
  deathPlace: null,
  isLiving: true,
  ...more,
});
const died = (deathDate: string, deathPlace: string | null = null) => ({
  deathDate,
  deathPlace,
  isLiving: false,
});

const children = (parents: string[], kids: string[]) =>
  parents.flatMap((parentId) =>
    kids.map((childId) => ({ parentId, childId, kind: "birth" as const })),
  );
const couple = (id: string, a: string, b: string, startDate: string | null) => ({
  id,
  personAId: a,
  personBId: b,
  kind: "married" as const,
  startDate,
  endDate: null,
});

/** A fictional family for the preview pages. The member of the preview is Nora. */
export const SAMPLE_TREE: TreeData = {
  people: [
    person("p-tom", "Tom", "Daly", "male", "1908", { birthPlace: "Dingle", ...died("1960") }),
    person("p-kit", "Catherine", "Daly", "female", "1910-05-02", {
      birthFamilyName: "Brennan",
      knownAs: "Nana Kit",
      birthPlace: "Ventry",
      ...died("1971-03-09", "Dingle"),
    }),
    person("p-michael", "Michael", "McKinney", "male", "1905", died("1979")),
    person("p-hannah", "Hannah", "McKinney", "female", "1909-11-20", {
      birthFamilyName: "Byrne",
      ...died("1994-02-01"),
    }),
    person("p-peg", "Peg", "Daly", "female", "1937-01-16", {
      birthPlace: "Dingle",
      pictureUrl: peg,
    }),
    person("p-joe", "Joe", "McKinney", "male", "1935-02-02", died("2001-11-30", "Tralee")),
    person("p-una", "Una", "Daly", "female", "1940-07-01"),
    person("p-sean", "Seán", "McKinney", "male", "1961-08-03", { birthPlace: "Tralee" }),
    person("p-brigid", "Brigid", "Walsh", "female", "1963-10-09"),
    person("p-maire", "Máire", "McKinney", "female", "1964-04-12"),
    person("p-ned", "Ned", "Daly", "male", "1968-09-14"),
    person("p-nora", "Nora", "McKinney", "female", "1990-06-21"),
    person("p-luca", "Luca", "Rossi", "male", "1989-03-05", { birthPlace: "Bologna" }),
    person("p-conor", "Conor", "McKinney", "male", "1992-01-26"),
    person("p-sile", "Síle", "Daly", "female", "2001-12-02"),
    person("p-aoife", "Aoife", "McKinney", "female", "2019-02-15"),
    person("p-finn", "Finn", "McKinney", "male", "2023-10-30"),
  ],
  parentLinks: [
    ...children(["p-tom", "p-kit"], ["p-peg", "p-una"]),
    ...children(["p-michael", "p-hannah"], ["p-joe"]),
    ...children(["p-peg", "p-joe"], ["p-sean", "p-maire"]),
    ...children(["p-una"], ["p-ned"]),
    ...children(["p-sean", "p-brigid"], ["p-nora", "p-conor"]),
    ...children(["p-ned"], ["p-sile"]),
    ...children(["p-nora", "p-luca"], ["p-aoife", "p-finn"]),
  ],
  partnerships: [
    couple("c1", "p-kit", "p-tom", "1934"),
    couple("c2", "p-hannah", "p-michael", "1932"),
    couple("c3", "p-joe", "p-peg", "1959-06-20"),
    couple("c4", "p-brigid", "p-sean", "1988-09-03"),
    { ...couple("c5", "p-luca", "p-nora", "2016"), kind: "partners" },
  ],
  milestones: [
    { id: "d1", personId: "p-peg", date: "1954-09", text: "Started work at the creamery" },
    { id: "d2", personId: "p-peg", date: "1975", text: "Moved to Tralee" },
    { id: "d3", personId: "p-nora", date: "2012", text: "Finished college in Cork" },
  ],
};

/** The newest changes to the sample tree. */
export const SAMPLE_CHANGES = [
  {
    actionId: "a3",
    summary: "added Finn McKinney",
    createdAt: "2027-01-05T10:00:00Z",
    undoneAt: null,
    byName: "Nora McKinney",
  },
  {
    actionId: "a2",
    summary: "changed Nana Kit",
    createdAt: "2026-12-28T10:00:00Z",
    undoneAt: null,
    byName: "Seán McKinney",
  },
  {
    actionId: "a1",
    summary: "removed Una Daly",
    createdAt: "2026-12-21T10:00:00Z",
    undoneAt: "2026-12-21T10:05:00Z",
    byName: "Máire McKinney",
  },
];

/** The files of Peg on the sample tree. The other people have no files. */
export const SAMPLE_FILES: PersonFileView[] = [
  {
    id: "f1",
    name: "Birth certificate",
    mime: "application/pdf",
    size: 348_000,
    createdAt: "2026-12-20T10:00:00Z",
    addedByName: "Seán McKinney",
    url: "#",
  },
  {
    id: "f2",
    name: "Letter from Una, Boston, 1962",
    mime: "image/jpeg",
    size: 2_310_000,
    createdAt: "2027-01-03T10:00:00Z",
    addedByName: "Nora McKinney",
    url: "#",
  },
];
