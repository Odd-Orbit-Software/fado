/**
 * Makes a family that does not exist, for development and for demonstrations.
 * The result is the same each time, so a screenshot from one day matches the next.
 */
import { randomUUID } from "node:crypto";
import type { ParentKind, PartialDate, PartnershipKind, PersonFields } from "@app/shared";

export type SeedPerson = PersonFields & { id: string; generation: number };
export type SeedFamily = {
  familyName: string;
  people: SeedPerson[];
  parentLinks: { parentId: string; childId: string; kind: ParentKind }[];
  partnerships: {
    personAId: string;
    personBId: string;
    kind: PartnershipKind;
    startDate: PartialDate | null;
  }[];
};

const FAMILY_NAME = "Brennan";
/** The year in which the youngest generation is "now". Fixed, so the result does not change. */
const NOW = 2026;

const GIVEN = {
  female: [
    ["Honora", "Bridget", "Margaret", "Ellen", "Catherine", "Johanna"],
    ["Maureen", "Eileen", "Kathleen", "Nuala", "Rita", "Philomena", "Josephine"],
    ["Deirdre", "Anne", "Geraldine", "Patricia", "Carmel", "Bernadette", "Sheila", "Helen"],
    ["Siobhán", "Emma", "Aoife", "Niamh", "Laura", "Michelle", "Sinéad", "Orla", "Claire"],
    ["Saoirse", "Mia", "Chloe", "Éabha", "Lucy", "Freya", "Zara", "Isla", "Molly", "Ruby"],
  ],
  male: [
    ["Tomás", "Patrick", "Michael", "Daniel", "Cornelius", "James"],
    ["Seán", "Liam", "Jack", "Frank", "Noel", "Gerard", "Brendan"],
    ["Declan", "Paul", "Kevin", "Brian", "Martin", "Eamon", "Colm", "Tony"],
    ["Conor", "David", "Mark", "Rory", "Cian", "Stephen", "Darragh", "Shane", "Karl"],
    ["Fionn", "Noah", "Oisín", "Leo", "Finn", "Luca", "Theo", "Max", "Tadhg", "Arlo"],
  ],
} as const;

/** The family names of the people who join the family as partners, with where they come from. */
const PARTNER_FAMILIES = [
  ["Daly", "Tralee, Ireland"],
  ["O'Shea", "Killarney, Ireland"],
  ["Walsh", "Cork, Ireland"],
  ["Fitzgerald", "Limerick, Ireland"],
  ["Murphy", "Boston, USA"],
  ["Hughes", "Liverpool, England"],
  ["Rossi", "Boston, USA"],
  ["Nowak", "Chicago, USA"],
  ["Campbell", "Glasgow, Scotland"],
  ["Nguyen", "Sydney, Australia"],
  ["Okafor", "London, England"],
  ["Lindqvist", "Gothenburg, Sweden"],
  ["García", "Valencia, Spain"],
  ["Byrne", "Dublin, Ireland"],
  ["Patel", "Leicester, England"],
  ["Keane", "Galway, Ireland"],
] as const;

/** Where each branch of the family lives. A child is born where the parents live. */
const HOME_PLACES = [
  "Dingle, Ireland",
  "Tralee, Ireland",
  "Boston, USA",
  "Liverpool, England",
  "Dublin, Ireland",
  "Sydney, Australia",
];

/** A small random number generator that gives the same numbers for the same seed. */
function createRandom(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    /** A whole number from `min` to `max`, with the two ends. */
    between: (min: number, max: number) => min + Math.floor(next() * (max - min + 1)),
    pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)] as T,
    chance: (probability: number) => next() < probability,
  };
}

const pad = (value: number) => String(value).padStart(2, "0");

export function makeSeedFamily(seed = 7): SeedFamily {
  const random = createRandom(seed);
  const family: SeedFamily = {
    familyName: `The ${FAMILY_NAME} Family`,
    people: [],
    parentLinks: [],
    partnerships: [],
  };
  const usedNames = new Set<string>();
  let partnerFamily = 0;

  /** The family knows less about a date the older it is. */
  const dateIn = (year: number): PartialDate => {
    const month = pad(random.between(1, 12));
    const day = pad(random.between(1, 28));
    if (year < 1900) {
      return String(year);
    }
    return year < 1930 && random.chance(0.5) ? `${year}-${month}` : `${year}-${month}-${day}`;
  };

  const addPerson = (input: {
    generation: number;
    sex: "female" | "male";
    familyName: string;
    birthYear: number;
    birthPlace: string;
  }): SeedPerson => {
    const names = GIVEN[input.sex][input.generation] ?? GIVEN[input.sex][4];
    let givenName = random.pick(names);
    for (
      let attempt = 0;
      usedNames.has(`${givenName} ${input.familyName}`) && attempt < 30;
      attempt += 1
    ) {
      givenName = random.pick(names);
    }
    usedNames.add(`${givenName} ${input.familyName}`);

    const age = NOW - input.birthYear;
    // People of the first two generations are dead. After that, the chance falls with the age.
    const isLiving = age < 78 || (age < 96 && random.chance(0.35));
    const deathYear = isLiving ? null : Math.min(NOW - 1, input.birthYear + random.between(58, 93));
    const person: SeedPerson = {
      id: randomUUID(),
      generation: input.generation,
      givenName,
      familyName: input.familyName,
      birthFamilyName: null,
      knownAs: null,
      sex: input.sex,
      birthDate: dateIn(input.birthYear),
      birthPlace: input.birthPlace,
      deathDate: deathYear === null ? null : dateIn(deathYear),
      deathPlace: null,
      isLiving,
    };
    family.people.push(person);
    return person;
  };

  const marry = (person: SeedPerson, birthYear: number, home: string) => {
    const [partnerName, partnerPlace] = PARTNER_FAMILIES[
      partnerFamily % PARTNER_FAMILIES.length
    ] ?? ["Daly", "Tralee, Ireland"];
    partnerFamily += 1;
    const partner = addPerson({
      generation: person.generation,
      sex: person.sex === "female" ? "male" : "female",
      familyName: partnerName,
      birthYear: birthYear + random.between(-4, 3),
      birthPlace: partnerPlace,
    });
    // In the older generations a woman took the family name of her husband.
    const wife = person.sex === "female" ? person : partner;
    const husband = person.sex === "female" ? partner : person;
    if (person.generation <= 2) {
      wife.birthFamilyName = wife.familyName;
      wife.familyName = husband.familyName;
    }
    const weddingYear =
      Math.max(birthYear, Number(partner.birthDate?.slice(0, 4))) + random.between(21, 29);
    const [personAId, personBId] = [person.id, partner.id].sort() as [string, string];
    family.partnerships.push({
      personAId,
      personBId,
      kind: person.generation >= 3 && random.chance(0.3) ? "partners" : "married",
      startDate: weddingYear < NOW ? dateIn(weddingYear) : null,
    });
    if (!person.isLiving) {
      person.deathPlace = home;
    }
    if (!partner.isLiving) {
      partner.deathPlace = home;
    }
    return { partner, weddingYear, childFamilyName: husband.familyName ?? FAMILY_NAME };
  };

  const CHILDREN_PER_COUPLE = [
    [4, 4],
    [2, 3],
    [1, 3],
    [1, 2],
  ] as const;
  const CHANCE_OF_PARTNER = [1, 0.85, 0.75, 0.6];

  const grow = (person: SeedPerson, birthYear: number, home: string) => {
    const generation = person.generation;
    if (generation >= 4 || !random.chance(CHANCE_OF_PARTNER[generation] ?? 0)) {
      return;
    }
    const { partner, weddingYear, childFamilyName } = marry(person, birthYear, home);
    if (weddingYear + 1 > NOW) {
      return;
    }
    const [min, max] = CHILDREN_PER_COUPLE[generation] ?? [1, 2];
    let childYear = weddingYear + random.between(1, 3);
    for (let count = random.between(min, max); count > 0 && childYear <= NOW; count -= 1) {
      const child = addPerson({
        generation: generation + 1,
        sex: random.chance(0.5) ? "female" : "male",
        familyName: childFamilyName,
        birthYear: childYear,
        birthPlace: home,
      });
      for (const parent of [person, partner]) {
        family.parentLinks.push({ parentId: parent.id, childId: child.id, kind: "birth" });
      }
      // Some children of the second and third generations move away, and their branch grows there.
      const childHome =
        generation >= 1 && generation <= 2 && random.chance(0.45) ? random.pick(HOME_PLACES) : home;
      grow(child, childYear, childHome);
      childYear += random.between(1, 4);
    }
  };

  const founder = addPerson({
    generation: 0,
    sex: "male",
    familyName: FAMILY_NAME,
    birthYear: 1887,
    birthPlace: "Dingle, Ireland",
  });
  grow(founder, 1887, "Dingle, Ireland");

  // A few people have a name that the family uses in place of the given name.
  const knownAs: Record<string, string> = {
    Honora: "Nana Nora",
    Cornelius: "Con",
    Philomena: "Phil",
  };
  for (const person of family.people) {
    person.knownAs = person.generation <= 1 ? (knownAs[person.givenName] ?? null) : null;
  }
  return family;
}
