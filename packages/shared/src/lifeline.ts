/**
 * What the tree knows about one life: its length in years, the close family,
 * and what happened in each year. The person page and the tree page use it.
 * This file has no database code, so the server and the front end can both use it.
 */
import { displayName, type ParentKind, type PartialDate, type PartnershipKind } from "./person.ts";

export type TreePerson = {
  id: string;
  givenName: string;
  familyName: string | null;
  birthFamilyName: string | null;
  knownAs: string | null;
  sex: "female" | "male" | null;
  birthDate: PartialDate | null;
  birthPlace: string | null;
  deathDate: PartialDate | null;
  deathPlace: string | null;
  isLiving: boolean;
  /** The address of the picture of the person. Null or absent when the person has no picture. */
  pictureUrl?: string | null;
};

export type TreeData = {
  people: readonly TreePerson[];
  parentLinks: readonly { parentId: string; childId: string; kind: ParentKind }[];
  partnerships: readonly {
    id: string;
    personAId: string;
    personBId: string;
    kind: PartnershipKind;
    startDate: PartialDate | null;
    endDate: PartialDate | null;
  }[];
  /** The dates that members added to the lives of people. Absent when a tree has none. */
  milestones?: readonly Milestone[];
};

/** A date in the life of a person that a member added, for example "Moved to Dublin". */
export type Milestone = { id: string; personId: string; date: PartialDate; text: string };

/** A day, with 1 for January. */
export type Day = { year: number; month: number; day: number };

const parts = (date: PartialDate) => date.split("-").map(Number) as [number, number?, number?];

/** The number of full years from a date to a later date. Where a month or a day is not known, the year decides. */
function fullYears(from: PartialDate, to: PartialDate) {
  const [fromYear, fromMonth, fromDay] = parts(from);
  const [toYear, toMonth, toDay] = parts(to);
  let years = toYear - fromYear;
  if (fromMonth !== undefined && toMonth !== undefined) {
    const isBefore =
      toMonth < fromMonth ||
      (toMonth === fromMonth && fromDay !== undefined && toDay !== undefined && toDay < fromDay);
    if (isBefore) {
      years -= 1;
    }
  }
  return Math.max(0, years);
}

const pad = (value: number) => String(value).padStart(2, "0");

/** The length of a life. `rings` is the number of full years, and `endYear` is the last year of the life so far. */
export type Life = { birthYear: number; endYear: number; rings: number };

/**
 * The length of the life of a person on the given day.
 * Null when the tree does not know the year of birth, or does not know when a dead person died.
 */
export function lifeOf(
  person: Pick<TreePerson, "birthDate" | "deathDate" | "isLiving">,
  today: Day,
): Life | null {
  if (person.birthDate === null) {
    return null;
  }
  const [birthYear] = parts(person.birthDate);
  if (person.deathDate !== null) {
    const [endYear] = parts(person.deathDate);
    return { birthYear, endYear, rings: fullYears(person.birthDate, person.deathDate) };
  }
  if (!person.isLiving || birthYear > today.year) {
    return null;
  }
  const now = `${today.year}-${pad(today.month)}-${pad(today.day)}`;
  return { birthYear, endYear: today.year, rings: fullYears(person.birthDate, now) };
}

/** The close family of one person. */
export type Relatives = {
  parents: { person: TreePerson; kind: ParentKind }[];
  partners: { person: TreePerson; kind: PartnershipKind; startDate: PartialDate | null }[];
  children: { person: TreePerson; kind: ParentKind }[];
  /** `half` is true when the tree shows that the two people share only one parent. */
  siblings: { person: TreePerson; half: boolean }[];
};

const byBirth = (a: { person: TreePerson }, b: { person: TreePerson }) =>
  (a.person.birthDate ?? "9999").localeCompare(b.person.birthDate ?? "9999") ||
  displayName(a.person).localeCompare(displayName(b.person));

/** Finds the parents, the partners, the children and the siblings of a person. Each list starts with the oldest. */
export function relativesOf(tree: TreeData, id: string): Relatives {
  const people = new Map(tree.people.map((person) => [person.id, person]));
  const parentIds = (childId: string) =>
    tree.parentLinks.filter((link) => link.childId === childId).map((link) => link.parentId);
  const mine = parentIds(id);

  const parents: Relatives["parents"] = [];
  const children: Relatives["children"] = [];
  const siblingIds = new Set<string>();
  for (const link of tree.parentLinks) {
    const parent = people.get(link.parentId);
    const child = people.get(link.childId);
    if (link.childId === id && parent !== undefined) {
      parents.push({ person: parent, kind: link.kind });
    }
    if (link.parentId === id && child !== undefined) {
      children.push({ person: child, kind: link.kind });
    }
    if (mine.includes(link.parentId) && link.childId !== id) {
      siblingIds.add(link.childId);
    }
  }

  const siblings: Relatives["siblings"] = [];
  for (const siblingId of siblingIds) {
    const person = people.get(siblingId);
    if (person !== undefined) {
      const theirs = parentIds(siblingId);
      const shared = theirs.filter((parentId) => mine.includes(parentId)).length;
      // With one known parent each, the tree does not show that the other parents differ.
      siblings.push({ person, half: shared === 1 && mine.length > 1 && theirs.length > 1 });
    }
  }

  const partners: Relatives["partners"] = [];
  for (const pair of tree.partnerships) {
    const otherId =
      pair.personAId === id ? pair.personBId : pair.personBId === id ? pair.personAId : null;
    const person = otherId === null ? undefined : people.get(otherId);
    if (person !== undefined) {
      partners.push({ person, kind: pair.kind, startDate: pair.startDate });
    }
  }

  return {
    parents: parents.sort(byBirth),
    partners: partners.sort(
      (a, b) => (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999") || byBirth(a, b),
    ),
    children: children.sort(byBirth),
    siblings: siblings.sort(byBirth),
  };
}

/** One thing that happened in a life, as the tree shows it. */
export type LifeEvent = {
  year: number;
  /** The age of the person at the end of that year. */
  age: number;
  kind:
    | "born"
    | "died"
    | "siblingBorn"
    | "partnered"
    | "childBorn"
    | "grandchildBorn"
    | "parentDied"
    | "partnerDied"
    /** A date that a member added. */
    | "own";
  /** The relative of the event. For "born", "died" and "own" it is the person. */
  other: TreePerson;
  /** Only for "own": the date that the member added. */
  milestone?: Milestone;
  /** For "partnered": how the two people are together. */
  partnership?: PartnershipKind;
};

const ORDER: LifeEvent["kind"][] = [
  "born",
  "siblingBorn",
  "partnered",
  "childBorn",
  "grandchildBorn",
  "parentDied",
  "partnerDied",
  "own",
  "died",
];

/** A name for one event that no other event of the same life has. */
export const lifeEventKey = (event: LifeEvent) =>
  `${event.kind}-${event.milestone?.id ?? event.other.id}`;

/**
 * What happened in the life of a person, from the dates of the close family and the dates that
 * members added: the oldest event first. The dates of the family are there only with a known
 * year, between the birth of the person and the end of the life. A date that a member added
 * is always there.
 */
export function lifeEvents(tree: TreeData, id: string, today: Day): LifeEvent[] {
  const person = tree.people.find((one) => one.id === id);
  if (person === undefined) {
    return [];
  }
  const life = lifeOf(person, today);
  const own: LifeEvent[] = (tree.milestones ?? [])
    .filter((one) => one.personId === id)
    .map((milestone) => {
      const [year] = parts(milestone.date);
      return {
        year,
        age: life === null ? 0 : year - life.birthYear,
        kind: "own",
        other: person,
        milestone,
      };
    });
  const inTime = (list: LifeEvent[]) =>
    list.sort(
      (a, b) =>
        a.year - b.year ||
        ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) ||
        (a.milestone?.date ?? "").localeCompare(b.milestone?.date ?? "") ||
        (a.other.birthDate ?? "").localeCompare(b.other.birthDate ?? "") ||
        (a.milestone?.id ?? "").localeCompare(b.milestone?.id ?? ""),
    );
  if (life === null) {
    return inTime(own);
  }
  const events: LifeEvent[] = [];
  const add = (
    kind: LifeEvent["kind"],
    date: PartialDate | null,
    other: TreePerson,
    partnership?: PartnershipKind,
  ) => {
    if (date === null) {
      return;
    }
    const [year] = parts(date);
    if (year >= life.birthYear && year <= life.endYear) {
      const event: LifeEvent = { year, age: year - life.birthYear, kind, other };
      if (partnership !== undefined) {
        event.partnership = partnership;
      }
      events.push(event);
    }
  };

  const family = relativesOf(tree, id);
  add("born", person.birthDate, person);
  add("died", person.deathDate, person);
  for (const sibling of family.siblings) {
    if ((sibling.person.birthDate ?? "") > (person.birthDate ?? "")) {
      add("siblingBorn", sibling.person.birthDate, sibling.person);
    }
  }
  for (const partner of family.partners) {
    add("partnered", partner.startDate, partner.person, partner.kind);
    add("partnerDied", partner.person.deathDate, partner.person);
  }
  for (const parent of family.parents) {
    add("parentDied", parent.person.deathDate, parent.person);
  }
  for (const child of family.children) {
    if (child.kind === "birth") {
      add("childBorn", child.person.birthDate, child.person);
    }
    for (const grandchild of relativesOf(tree, child.person.id).children) {
      if (child.kind === "birth" && grandchild.kind === "birth") {
        add("grandchildBorn", grandchild.person.birthDate, grandchild.person);
      }
    }
  }
  // A grandchild with two parents who are both children of the person shows one time.
  const seen = new Set<string>();
  return inTime([
    ...events.filter((event) => {
      const key = `${event.kind} ${event.other.id}`;
      return seen.has(key) ? false : seen.add(key);
    }),
    ...own,
  ]);
}

/**
 * The generation of each person, with 0 for the oldest generation of the tree.
 * A child is one generation or more after each parent. Two partners are in the same generation.
 */
export function generationsOf(tree: TreeData): Map<string, number> {
  const generation = new Map<string, number>(tree.people.map((person) => [person.id, 0]));
  // Each pass moves a person down. A tree with a loop stops after a fixed number of passes.
  for (let pass = 0; pass < tree.people.length + 2; pass++) {
    let hasChange = false;
    const lower = (id: string, least: number) => {
      const now = generation.get(id);
      if (now !== undefined && now < least) {
        generation.set(id, least);
        hasChange = true;
      }
    };
    for (const link of tree.parentLinks) {
      lower(link.childId, (generation.get(link.parentId) ?? 0) + 1);
    }
    for (const pair of tree.partnerships) {
      const deepest = Math.max(
        generation.get(pair.personAId) ?? 0,
        generation.get(pair.personBId) ?? 0,
      );
      lower(pair.personAId, deepest);
      lower(pair.personBId, deepest);
    }
    if (!hasChange) {
      break;
    }
  }
  return generation;
}
