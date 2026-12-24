import { describe, expect, it } from "vitest";
import { birthdaysInMonth, nextBirthday } from "../src/birthdays.ts";

const person = (id: string, givenName: string, birthDate: string | null, isLiving = true) => ({
  id,
  givenName,
  familyName: null,
  knownAs: null,
  birthDate,
  isLiving,
});

describe("birthdaysInMonth", () => {
  it("gives the birthdays of the month, sorted by day, with the new age", () => {
    const people = [
      person("a", "Conor", "1991-01-19"),
      person("b", "Peg", "1936-01-02"),
      person("c", "Aoife", "1998-03-07"),
    ];
    expect(birthdaysInMonth(people, 2026, 1)).toEqual([
      { personId: "b", name: "Peg", day: 2, age: 90 },
      { personId: "a", name: "Conor", day: 19, age: 35 },
    ]);
  });

  it("leaves out a person whose day of birth is not known", () => {
    const people = [
      person("a", "Tom", "1931-01"),
      person("b", "Una", "1931"),
      person("c", "Ed", null),
    ];
    expect(birthdaysInMonth(people, 2026, 1)).toEqual([]);
  });

  it("leaves out a person who died", () => {
    expect(birthdaysInMonth([person("a", "Tom", "1931-01-05", false)], 2026, 1)).toEqual([]);
  });

  it("leaves out a child who is born in the given year or later", () => {
    const people = [person("a", "Baby", "2026-01-05"), person("b", "Next", "2027-01-06")];
    expect(birthdaysInMonth(people, 2026, 1)).toEqual([]);
  });

  it("sorts two birthdays on one day by name", () => {
    const people = [person("a", "Seán", "1964-05-01"), person("b", "Máire", "1961-05-01")];
    expect(birthdaysInMonth(people, 2026, 5).map((birthday) => birthday.name)).toEqual([
      "Máire",
      "Seán",
    ]);
  });
});

describe("nextBirthday", () => {
  const people = [
    person("a", "Conor", "1992-01-26"),
    person("b", "Peg", "1937-01-16"),
    person("c", "Aoife", "2019-02-15"),
  ];

  it("gives the first birthday on or after the day, with the new age", () => {
    expect(nextBirthday(people, 2027, 1, 8)).toEqual({
      personId: "b",
      name: "Peg",
      day: 16,
      month: 1,
      year: 2027,
      birthYear: 1937,
      age: 90,
    });
    expect(nextBirthday(people, 2027, 1, 16)?.name).toBe("Peg");
    expect(nextBirthday(people, 2027, 1, 17)?.name).toBe("Conor");
  });

  it("goes into the next year when no birthday is left in this year", () => {
    const found = nextBirthday(people, 2027, 3, 1);
    expect(found?.name).toBe("Peg");
    expect(found?.year).toBe(2028);
    expect(found?.age).toBe(91);
  });

  it("leaves out people who are not living and dates that are not complete", () => {
    const others = [
      person("a", "Tom", "1931-01"),
      person("b", "Una", null),
      person("c", "Ed", "1930-05-05", false),
    ];
    expect(nextBirthday(others, 2027, 1, 8)).toBeNull();
  });

  it("gives a person who is born on 29 February a birthday only in a leap year", () => {
    const leap = [person("a", "Fia", "2000-02-29")];
    expect(nextBirthday(leap, 2027, 1, 8)).toBeNull();
    expect(nextBirthday(leap, 2028, 1, 8)?.day).toBe(29);
  });

  it("leaves out a person who is born after the birthday", () => {
    expect(nextBirthday([person("a", "Baby", "2027-06-01")], 2027, 1, 8)).toBeNull();
  });
});
