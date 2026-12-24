import { displayName, type PartialDate } from "./person.ts";

/** One line of the birthday list on the home page. */
export type Birthday = {
  personId: string;
  name: string;
  /** The day of the month, from 1. */
  day: number;
  /** The age that the person gets in the given year. */
  age: number;
};

type PersonWithBirth = {
  id: string;
  givenName: string;
  familyName: string | null;
  knownAs: string | null;
  birthDate: PartialDate | null;
  isLiving: boolean;
};

/**
 * The birthdays in one month, sorted by day and then by name.
 * The list has only living people, and only people whose day of birth the tree knows.
 * `month` is 1 for January.
 */
export function birthdaysInMonth(
  people: readonly PersonWithBirth[],
  year: number,
  month: number,
): Birthday[] {
  const birthdays: Birthday[] = [];
  for (const person of people) {
    const [birthYear, birthMonth, day] = (person.birthDate ?? "").split("-").map(Number);
    if (!person.isLiving || birthYear === undefined || day === undefined || birthMonth !== month) {
      continue;
    }
    // A person who is born later in the given year has no birthday in it yet.
    if (birthYear >= year) {
      continue;
    }
    birthdays.push({ personId: person.id, name: displayName(person), day, age: year - birthYear });
  }
  return birthdays.sort((a, b) => a.day - b.day || a.name.localeCompare(b.name));
}

/** The next birthday in the family, with its full date. */
export type NextBirthday = Birthday & {
  /** The month of the birthday, from 1. */
  month: number;
  /** The year in which the birthday comes. */
  year: number;
  /** The year of birth. */
  birthYear: number;
};

/**
 * The first birthday on or after the given day, in the 12 months that start on that day.
 * It counts only living people whose day of birth the tree knows. `month` is 1 for January.
 * A person who is born on 29 February has a birthday only in a leap year.
 */
export function nextBirthday(
  people: readonly PersonWithBirth[],
  year: number,
  month: number,
  day: number,
): NextBirthday | null {
  let best: NextBirthday | null = null;
  for (const person of people) {
    const [birthYear, birthMonth, birthDay] = (person.birthDate ?? "").split("-").map(Number);
    if (
      !person.isLiving ||
      birthYear === undefined ||
      birthMonth === undefined ||
      birthDay === undefined
    ) {
      continue;
    }
    const isLater = birthMonth > month || (birthMonth === month && birthDay >= day);
    const inYear = isLater ? year : year + 1;
    // The date must exist in that year, and the person must be born before it.
    if (new Date(inYear, birthMonth - 1, birthDay).getMonth() !== birthMonth - 1) {
      continue;
    }
    if (birthYear >= inYear) {
      continue;
    }
    const found: NextBirthday = {
      personId: person.id,
      name: displayName(person),
      day: birthDay,
      month: birthMonth,
      year: inYear,
      birthYear,
      age: inYear - birthYear,
    };
    const order = (b: NextBirthday) => b.year * 10000 + b.month * 100 + b.day;
    if (
      best === null ||
      order(found) < order(best) ||
      (order(found) === order(best) && found.name.localeCompare(best.name) < 0)
    ) {
      best = found;
    }
  }
  return best;
}
