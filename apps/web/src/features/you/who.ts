import type { TreeData, TreePerson } from "@app/shared";
import { firstName, lifeYears } from "../people/words.ts";

/** A name with small letters and no accents: "Seán" is "sean". */
const plain = (text: string | null) =>
  (text ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();

const wordsOf = (text: string | null) => plain(text).split(/\s+/).filter(Boolean);

/** The newest person first: a member is more often a young person of the tree. */
const youngestFirst = (a: TreePerson, b: TreePerson) =>
  (b.birthDate ?? "").localeCompare(a.birthDate ?? "");

/**
 * The living people of the tree who can be the member with this name. The people with the
 * first name and the family name are the result. If the tree has none, the people with the
 * first name are the result.
 */
export function peopleNamed(name: string, people: readonly TreePerson[]): TreePerson[] {
  const words = wordsOf(name);
  const first = words[0];
  if (first === undefined) {
    return [];
  }
  const last = words.length > 1 ? words.at(-1) : undefined;
  const full: TreePerson[] = [];
  const firstOnly: TreePerson[] = [];
  for (const person of people) {
    if (!person.isLiving) {
      continue;
    }
    const known = wordsOf(person.knownAs);
    const hasFirst = wordsOf(person.givenName)[0] === first || known[0] === first;
    if (!hasFirst) {
      continue;
    }
    const hasLast =
      last !== undefined &&
      [
        ...wordsOf(person.familyName),
        ...wordsOf(person.birthFamilyName),
        ...known.slice(1),
      ].includes(last);
    (hasLast ? full : firstOnly).push(person);
  }
  return (full.length > 0 ? full : firstOnly).sort(youngestFirst).slice(0, 6);
}

/** The living people of the tree who have each word of the text in a name. Eight at most. */
export function peopleFound(text: string, people: readonly TreePerson[]): TreePerson[] {
  const words = wordsOf(text);
  if (plain(text).length < 2) {
    return [];
  }
  return people
    .filter((person) => {
      const names = plain(
        [person.givenName, person.knownAs, person.familyName, person.birthFamilyName]
          .filter(Boolean)
          .join(" "),
      );
      return person.isLiving && words.every((word) => names.includes(word));
    })
    .sort(youngestFirst)
    .slice(0, 8);
}

/** One line that tells two people with the same name apart: the year of birth and the parents. */
export function whoWords(tree: TreeData, person: TreePerson) {
  const parents = tree.parentLinks
    .filter((link) => link.childId === person.id)
    .flatMap((link) => tree.people.find((one) => one.id === link.parentId) ?? [])
    .slice(0, 2)
    .map(firstName);
  return [lifeYears(person), parents.length > 0 ? `Child of ${parents.join(" and ")}` : ""]
    .filter((part) => part !== "")
    .join(". ");
}

/** The first name and the family name that a form for a new person starts with. */
export function namesOf(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return words.length < 2
    ? { givenName: words[0] ?? "", familyName: "" }
    : { givenName: words.slice(0, -1).join(" "), familyName: words.at(-1) ?? "" };
}
