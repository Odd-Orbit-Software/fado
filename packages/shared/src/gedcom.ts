import type { TreeData } from "./lifeline.ts";
import {
  type ParentKind,
  type PartialDate,
  type PartnershipKind,
  type PersonFields,
  partialDateSchema,
} from "./person.ts";

/**
 * GEDCOM is the file format that genealogy programs use to give a family tree to a different program.
 * This file reads and writes version 5.5.1, the version that most programs use.
 * The site keeps less than a GEDCOM file can hold: the names, the sex, the birth, the death,
 * the parents and the partners. The reader ignores the other facts.
 */

const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** A person of a GEDCOM file. `ref` is the name of the person in the file, for example "I12". */
export type GedcomPerson = PersonFields & { ref: string };

export type GedcomTree = {
  people: GedcomPerson[];
  parentLinks: { parentRef: string; childRef: string; kind: ParentKind }[];
  partnerships: {
    aRef: string;
    bRef: string;
    kind: PartnershipKind;
    startDate: PartialDate | null;
    endDate: PartialDate | null;
  }[];
  /** The number of people in the file who have no first name. The reader names them "Unknown". */
  noName: number;
};

type Line = { level: number; ref: string | null; tag: string; value: string; children: Line[] };

/** Makes the tree of lines of a GEDCOM file. A line with a higher level belongs to the line above it. */
function parseLines(text: string) {
  const roots: Line[] = [];
  const open: Line[] = [];
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/)) {
    const found = /^\s*(\d+)\s+(?:@([^@]+)@\s+)?([A-Za-z0-9_]+)(?: (.*))?$/.exec(raw);
    if (found === null) {
      continue;
    }
    const line: Line = {
      level: Number(found[1]),
      ref: found[2] ?? null,
      tag: (found[3] ?? "").toUpperCase(),
      value: found[4] ?? "",
      children: [],
    };
    open.length = Math.min(open.length, line.level);
    const parent = open[line.level - 1];
    // A long value continues on the next lines: CONC with no space, CONT on a new line.
    if (parent !== undefined && (line.tag === "CONC" || line.tag === "CONT")) {
      parent.value += (line.tag === "CONT" ? "\n" : "") + line.value;
      continue;
    }
    if (line.level === 0) {
      roots.push(line);
    } else if (parent !== undefined) {
      parent.children.push(line);
    } else {
      continue;
    }
    open[line.level] = line;
  }
  return roots;
}

const child = (line: Line | undefined, tag: string) =>
  line?.children.find((one) => one.tag === tag);
const children = (line: Line, tag: string) => line.children.filter((one) => one.tag === tag);
const clean = (value: string | undefined) => {
  const text = (value ?? "").replace(/\s+/g, " ").trim().slice(0, 200);
  return text === "" ? null : text;
};
const pointer = (value: string | undefined) => /^@([^@]+)@/.exec(value ?? "")?.[1] ?? null;

/**
 * Reads a GEDCOM date, for example "14 MAR 1902", "ABT 1902" or "BET 1900 AND 1905".
 * The site keeps the first date and not the words "about", "before" or "between".
 * A date with no year gives null.
 */
export function readGedcomDate(value: string): PartialDate | null {
  const found =
    /(?:(?:^|\s)(\d{1,2})\s+)?(?:(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC)[A-Z]*\.?\s+)?(\d{3,4})(?!\d)/i.exec(
      value,
    );
  if (found === null) {
    return null;
  }
  const year = (found[3] ?? "").padStart(4, "0");
  const month = found[2] === undefined ? 0 : MONTHS.indexOf(found[2].toUpperCase().slice(0, 3)) + 1;
  const two = (part: number) => String(part).padStart(2, "0");
  const tries = [
    month > 0 && found[1] !== undefined ? `${year}-${two(month)}-${two(Number(found[1]))}` : null,
    month > 0 ? `${year}-${two(month)}` : null,
    year,
  ];
  // A day that does not exist, such as 31 February, gives the month and the year.
  return tries.find((one) => one !== null && partialDateSchema.safeParse(one).success) ?? null;
}

/** Writes a date of the site as a GEDCOM date: "1902-03-14" gives "14 MAR 1902". */
export function writeGedcomDate(date: PartialDate) {
  const [year, month, day] = date.split("-");
  return [day === undefined ? "" : String(Number(day)), MONTHS[Number(month) - 1] ?? "", year]
    .filter((part) => part !== "")
    .join(" ");
}

function readNames(record: Line) {
  let givenName: string | null = null;
  let familyName: string | null = null;
  let birthFamilyName: string | null = null;
  let knownAs: string | null = null;
  for (const [index, name] of children(record, "NAME").entries()) {
    const parts = /^([^/]*)(?:\/([^/]*)\/)?/.exec(name.value);
    const given = clean(child(name, "GIVN")?.value) ?? clean(parts?.[1]);
    const surname = clean(child(name, "SURN")?.value) ?? clean(parts?.[2]);
    const type = (child(name, "TYPE")?.value ?? "").toLowerCase();
    const married = clean(child(name, "_MARNM")?.value);
    if (index === 0) {
      givenName = given;
      familyName = surname;
      knownAs = clean(child(name, "NICK")?.value);
      if (married !== null && married !== surname) {
        birthFamilyName = surname;
        familyName = married;
      }
    } else if (surname !== null && surname !== familyName) {
      if (type === "married") {
        // The first name of the file was the name at birth.
        birthFamilyName ??= familyName;
        familyName = surname;
      } else if (type === "birth" || type === "maiden") {
        birthFamilyName ??= surname;
      }
    }
  }
  return { givenName, familyName, birthFamilyName, knownAs };
}

const PEDIGREE: Record<string, ParentKind> = {
  adopted: "adoptive",
  adoptive: "adoptive",
  foster: "foster",
  step: "step",
};

/**
 * Reads a GEDCOM file. `year` is the year of today: a person with no death in the file is
 * not living if the birth was more than 110 years before, or if a child was born more than 85 years before.
 * The function throws an error for a text that is not a GEDCOM file.
 */
export function readGedcom(text: string, year: number): GedcomTree {
  const roots = parseLines(text);
  if (roots[0]?.tag !== "HEAD" || !roots.some((one) => one.tag === "INDI")) {
    throw new Error("This file is not a GEDCOM file with people in it.");
  }
  const people = new Map<string, GedcomPerson>();
  const hasDeath = new Set<string>();
  /** The kind of parent for a child in a family, from the record of the child. */
  const pedigree = new Map<string, ParentKind>();
  let noName = 0;

  for (const record of roots) {
    if (record.tag !== "INDI" || record.ref === null) {
      continue;
    }
    const names = readNames(record);
    if (names.givenName === null) {
      noName += 1;
    }
    const birth = child(record, "BIRT");
    const death = child(record, "DEAT");
    const sex = (child(record, "SEX")?.value ?? "").trim().toUpperCase();
    if (death !== undefined) {
      hasDeath.add(record.ref);
    }
    for (const family of children(record, "FAMC")) {
      const kind = PEDIGREE[(child(family, "PEDI")?.value ?? "").trim().toLowerCase()];
      const familyRef = pointer(family.value);
      if (kind !== undefined && familyRef !== null) {
        pedigree.set(`${familyRef} ${record.ref}`, kind);
      }
    }
    people.set(record.ref, {
      ref: record.ref,
      givenName: names.givenName ?? "Unknown",
      familyName: names.familyName,
      birthFamilyName: names.birthFamilyName === names.familyName ? null : names.birthFamilyName,
      knownAs: names.knownAs,
      sex: sex === "F" ? "female" : sex === "M" ? "male" : null,
      birthDate: readGedcomDate(child(birth, "DATE")?.value ?? ""),
      birthPlace: clean(child(birth, "PLAC")?.value),
      deathDate: readGedcomDate(child(death, "DATE")?.value ?? ""),
      deathPlace: clean(child(death, "PLAC")?.value),
      isLiving: death === undefined,
    });
  }

  const parentLinks = new Map<string, GedcomTree["parentLinks"][number]>();
  const partnerships = new Map<string, GedcomTree["partnerships"][number]>();
  for (const record of roots) {
    if (record.tag !== "FAM") {
      continue;
    }
    const parents = [...children(record, "HUSB"), ...children(record, "WIFE")]
      .map((one) => pointer(one.value))
      .filter((ref): ref is string => ref !== null && people.has(ref));
    const [a, b] = parents;
    if (a !== undefined && b !== undefined && a !== b) {
      const marriage = child(record, "MARR");
      const end = child(record, "DIV") ?? child(record, "ANUL");
      const key = [a, b].sort().join(" ");
      if (!partnerships.has(key)) {
        partnerships.set(key, {
          aRef: a,
          bRef: b,
          kind: marriage !== undefined ? "married" : "partners",
          startDate: readGedcomDate(child(marriage, "DATE")?.value ?? ""),
          endDate: readGedcomDate(child(end, "DATE")?.value ?? ""),
        });
      }
    }
    for (const one of children(record, "CHIL")) {
      const childRef = pointer(one.value);
      if (childRef === null || !people.has(childRef)) {
        continue;
      }
      const kind = pedigree.get(`${record.ref} ${childRef}`) ?? "birth";
      for (const parentRef of parents) {
        if (parentRef !== childRef) {
          parentLinks.set(`${parentRef} ${childRef}`, { parentRef, childRef, kind });
        }
      }
    }
  }

  // A person with no death in the file is not living if the dates show a long time.
  const birthYear = (ref: string) => {
    const date = people.get(ref)?.birthDate ?? null;
    return date === null ? null : Number(date.slice(0, 4));
  };
  const childrenOf = Map.groupBy(parentLinks.values(), (link) => link.parentRef);
  for (const person of people.values()) {
    if (hasDeath.has(person.ref)) {
      continue;
    }
    const born = birthYear(person.ref);
    const oldChild = (childrenOf.get(person.ref) ?? []).some((link) => {
      const childBorn = birthYear(link.childRef);
      return childBorn !== null && childBorn < year - 85;
    });
    if ((born !== null && born < year - 110) || oldChild) {
      person.isLiving = false;
    }
  }

  return {
    people: [...people.values()],
    parentLinks: [...parentLinks.values()],
    partnerships: [...partnerships.values()],
    noName,
  };
}

const PEDI_OF: Record<ParentKind, string> = {
  birth: "birth",
  adoptive: "adopted",
  foster: "foster",
  step: "step",
};

/**
 * Writes a tree as a GEDCOM file. `source` is the name of the program that writes the file.
 * A GEDCOM family has two parents at most. A couple of the tree is one family. The parents
 * of a child who are not a couple are one family when they are the two birth parents.
 */
export function writeGedcom(tree: TreeData, source: string) {
  const refOf = new Map(tree.people.map((person, index) => [person.id, `I${index + 1}`]));
  type Family = {
    ref: string;
    parents: string[];
    children: { id: string; kind: ParentKind }[];
    partnership: TreeData["partnerships"][number] | null;
  };
  const families = new Map<string, Family>();
  const familyOf = (parents: string[], partnership: Family["partnership"] = null) => {
    const key = [...parents].sort().join(" ");
    let family = families.get(key);
    if (family === undefined) {
      family = { ref: `F${families.size + 1}`, parents, children: [], partnership };
      families.set(key, family);
    }
    return family;
  };
  const known = (id: string) => refOf.has(id);
  for (const one of tree.partnerships) {
    if (known(one.personAId) && known(one.personBId)) {
      familyOf([one.personAId, one.personBId], one);
    }
  }
  const parentsOf = Map.groupBy(
    tree.parentLinks.filter((link) => known(link.parentId) && known(link.childId)),
    (link) => link.childId,
  );
  for (const [childId, links] of parentsOf) {
    const left = [...links];
    const place = (parents: typeof links) => {
      const first = parents[0];
      if (first === undefined) {
        return;
      }
      familyOf(parents.map((one) => one.parentId)).children.push({ id: childId, kind: first.kind });
      for (const one of parents) {
        left.splice(left.indexOf(one), 1);
      }
    };
    // First the parents who are a couple, then the two birth parents, then each other parent.
    for (const a of links) {
      const b = links.find(
        (other) =>
          other !== a &&
          left.includes(a) &&
          left.includes(other) &&
          families.has([a.parentId, other.parentId].sort().join(" ")),
      );
      if (b !== undefined) {
        place([a, b]);
      }
    }
    const birth = left.filter((one) => one.kind === "birth");
    if (birth.length === 2) {
      place(birth);
    }
    for (const one of [...left]) {
      place([one]);
    }
  }

  const byId = new Map(tree.people.map((person) => [person.id, person]));
  const lines = [
    "0 HEAD",
    `1 SOUR ${source}`,
    "1 GEDC",
    "2 VERS 5.5.1",
    "2 FORM LINEAGE-LINKED",
    "1 CHAR UTF-8",
  ];
  const fact = (tag: string, date: PartialDate | null, place: string | null, known = false) => {
    if (date === null && place === null) {
      // "Y" says that the event happened, when the family knows no date and no place.
      return known ? [`1 ${tag} Y`] : [];
    }
    return [
      `1 ${tag}`,
      ...(date === null ? [] : [`2 DATE ${writeGedcomDate(date)}`]),
      ...(place === null ? [] : [`2 PLAC ${place}`]),
    ];
  };
  for (const person of tree.people) {
    const ref = refOf.get(person.id);
    const surname = person.familyName ?? "";
    lines.push(
      `0 @${ref}@ INDI`,
      `1 NAME ${person.givenName} /${surname}/`,
      `2 GIVN ${person.givenName}`,
      ...(surname === "" ? [] : [`2 SURN ${surname}`]),
      ...(person.knownAs === null ? [] : [`2 NICK ${person.knownAs}`]),
    );
    if (person.birthFamilyName !== null && person.birthFamilyName !== person.familyName) {
      lines.push(`1 NAME ${person.givenName} /${person.birthFamilyName}/`, "2 TYPE birth");
    }
    if (person.sex !== null) {
      lines.push(`1 SEX ${person.sex === "female" ? "F" : "M"}`);
    }
    lines.push(
      ...fact("BIRT", person.birthDate, person.birthPlace),
      ...fact("DEAT", person.deathDate, person.deathPlace, !person.isLiving),
    );
    for (const family of families.values()) {
      const asChild = family.children.find((one) => one.id === person.id);
      if (asChild !== undefined) {
        lines.push(`1 FAMC @${family.ref}@`, `2 PEDI ${PEDI_OF[asChild.kind]}`);
      }
      if (family.parents.includes(person.id)) {
        lines.push(`1 FAMS @${family.ref}@`);
      }
    }
  }
  for (const family of families.values()) {
    lines.push(`0 @${family.ref}@ FAM`);
    // GEDCOM 5.5.1 has one place for a husband and one for a wife. A man goes first when the file can show it.
    const [first, second] = [...family.parents].sort(
      (a, b) => Number(byId.get(a)?.sex === "female") - Number(byId.get(b)?.sex === "female"),
    );
    if (first !== undefined) {
      const alone = second === undefined && byId.get(first)?.sex === "female";
      lines.push(`1 ${alone ? "WIFE" : "HUSB"} @${refOf.get(first)}@`);
    }
    if (second !== undefined) {
      lines.push(`1 WIFE @${refOf.get(second)}@`);
    }
    for (const one of family.children) {
      lines.push(`1 CHIL @${refOf.get(one.id)}@`);
    }
    const { partnership } = family;
    if (partnership !== null) {
      if (partnership.kind === "married") {
        lines.push(...fact("MARR", partnership.startDate, null, true));
      }
      if (partnership.endDate !== null) {
        lines.push(...fact("DIV", partnership.endDate, null));
      }
    }
  }
  lines.push("0 TRLR");
  // A value of a GEDCOM line is one line of text.
  return `${lines.map((line) => line.replace(/[\r\n]+/g, " ")).join("\n")}\n`;
}
