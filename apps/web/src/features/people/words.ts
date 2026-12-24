import {
  type Day,
  describeKinship,
  displayName,
  findKinship,
  type KinGraph,
  type LifeEvent,
  type PartialDate,
  type TreePerson,
} from "@app/shared";
import { MONTHS } from "../../ui/DateFields.tsx";

/** Today as the tree functions need it. */
export const dayOf = (date: Date): Day => ({
  year: date.getFullYear(),
  month: date.getMonth() + 1,
  day: date.getDate(),
});

/** The first name that the family uses for a person. */
export const firstName = (person: Pick<TreePerson, "givenName" | "knownAs">) =>
  person.knownAs ?? person.givenName;

/** A date in words: "1937", "January 1937" or "16 January 1937". */
export function dateWords(date: PartialDate) {
  const [year, month, day] = date.split("-").map(Number);
  const monthName = month === undefined ? undefined : MONTHS[month - 1];
  return [day, monthName, year].filter((part) => part !== undefined).join(" ");
}

/** The years of a life: "1910 to 1971", "Born 1937" or nothing when the tree has no year. */
export function lifeYears(person: Pick<TreePerson, "birthDate" | "deathDate" | "isLiving">) {
  const born = person.birthDate?.slice(0, 4);
  const died = person.deathDate?.slice(0, 4);
  // The spaces do not break, so a year never stands alone on a line.
  if (born !== undefined && died !== undefined) {
    return `${born}\u00a0to\u00a0${died}`;
  }
  if (born !== undefined) {
    return `Born\u00a0${born}`;
  }
  return died !== undefined ? `Died\u00a0${died}` : "";
}

const capital = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);

/** How a person is related to the member who looks: "Your grandmother", "You", or null. */
export function kinWords(graph: KinGraph, viewerId: string | null, person: TreePerson) {
  if (viewerId === null) {
    return null;
  }
  if (viewerId === person.id) {
    return "You";
  }
  const kinship = findKinship(graph, viewerId, person.id);
  if (kinship === null) {
    return null;
  }
  const words = describeKinship(kinship, person.sex);
  // "Partner of your first cousin" already has the word "your".
  return words.startsWith("partner of your ") ? `P${words.slice(1)}` : `Your ${words}`;
}

const bySex = (person: TreePerson, female: string, male: string, other: string) =>
  person.sex === "female" ? female : person.sex === "male" ? male : other;

/** One sentence for an event in the life of `of`. */
export function eventWords(event: LifeEvent, of: TreePerson) {
  const first = firstName(of);
  const other = firstName(event.other);
  const place = (text: string | null) => (text === null ? "" : ` in ${text}`);
  switch (event.kind) {
    case "born":
      return `${first} is born${place(of.birthPlace)}.`;
    case "died":
      return `${first} dies${place(of.deathPlace)}.`;
    case "siblingBorn":
      return `A ${bySex(event.other, "sister", "brother", "sibling")}, ${other}, is born.`;
    case "partnered":
      return event.partnership === "married"
        ? `${first} and ${other} marry.`
        : `${first} and ${other} become partners.`;
    case "childBorn":
      return `A ${bySex(event.other, "daughter", "son", "child")}, ${other}, is born.`;
    case "grandchildBorn":
      return `A ${bySex(event.other, "granddaughter", "grandson", "grandchild")}, ${other}, is born.`;
    case "parentDied":
      return `${capital(other)}, the ${bySex(event.other, "mother", "father", "parent")} of ${first}, dies.`;
    case "partnerDied":
      return `${capital(other)}, the ${bySex(event.other, "wife", "husband", "partner")} of ${first}, dies.`;
    case "own": {
      // The words of the member, with a full stop as the other lines have.
      const text = event.milestone?.text ?? "";
      return /[.!?…]$/.test(text) ? text : `${text}.`;
    }
  }
}

/** The full name of a person, for a list of all people. */
export const fullName = (person: TreePerson) => displayName(person);
