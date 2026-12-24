import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  eventDayWords,
  eventFieldsSchema,
  eventTimeWords,
  eventWhenWords,
  familyDays,
} from "../src/index.ts";

const fields = {
  title: "Peg’s 90th birthday",
  date: "2027-01-16",
  time: "19:30",
  place: "",
  details: "",
};

describe("eventFieldsSchema", () => {
  it("takes an event with a day, and with or without a time", () => {
    expect(eventFieldsSchema.parse({ ...fields, title: "  Peg’s 90th birthday " }).title).toBe(
      "Peg’s 90th birthday",
    );
    expect(eventFieldsSchema.safeParse({ ...fields, time: null }).success).toBe(true);
  });

  it("refuses an event with no name, no day or a day that does not exist", () => {
    const problem = (more: object) =>
      eventFieldsSchema.safeParse({ ...fields, ...more }).error?.issues[0]?.message;
    expect(problem({ title: " " })).toBe("Give the event a name.");
    expect(problem({ date: "" })).toBe("Choose the day.");
    expect(problem({ date: "2027-02-30" })).toBe("This date does not exist.");
    expect(problem({ time: "25:00" })).toBe("Give the time as hours and minutes.");
  });
});

describe("the words of a day", () => {
  it("writes the day and the time", () => {
    expect(eventDayWords("2027-01-16")).toBe("Saturday 16 January 2027");
    expect(eventDayWords("2027-01-16", "2027-01-08")).toBe("Saturday 16 January");
    expect(eventDayWords("2028-01-16", "2027-01-08")).toBe("Sunday 16 January 2028");
    expect(eventDayWords("2027-01-08", "2027-01-08")).toBe("Today");
    expect(eventDayWords("2027-01-09", "2027-01-08")).toBe("Tomorrow");
    expect(eventTimeWords("19:30")).toBe("7:30 pm");
    expect(eventTimeWords("11:00")).toBe("11 am");
    expect(eventTimeWords("00:05")).toBe("12:05 am");
    expect(eventTimeWords("12:00")).toBe("12 pm");
    expect(eventWhenWords(fields)).toBe("Saturday 16 January 2027 at 7:30 pm");
    expect(eventWhenWords({ date: "2027-01-16", time: null }, "2027-01-08")).toBe(
      "Saturday 16 January",
    );
  });

  it("counts days", () => {
    expect(daysBetween("2027-01-08", "2027-01-16")).toBe(8);
    expect(daysBetween("2027-03-27", "2027-03-29")).toBe(2);
    expect(daysBetween("2027-01-16", "2027-01-08")).toBe(-8);
    expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
    expect(addDays("2028-02-28", 2)).toBe("2028-03-01");
  });
});

describe("familyDays", () => {
  const person = (
    id: string,
    birthDate: string | null,
    isLiving = true,
    knownAs: string | null = null,
  ) => ({
    id,
    givenName: id,
    familyName: "Daly",
    birthFamilyName: null,
    knownAs,
    sex: null,
    birthDate,
    birthPlace: null,
    deathDate: null,
    deathPlace: null,
    isLiving,
  });
  const tree = {
    people: [
      person("Peg", "1937-01-16"),
      person("Joe", "1935-11-02"),
      person("Tom", "1908-01-20", false),
      person("Una", "1940"),
      person("Leap", "2000-02-29"),
      person("Baby", "2027-03-01"),
    ],
    partnerships: [
      {
        id: "m1",
        personAId: "Peg",
        personBId: "Joe",
        kind: "married",
        startDate: "1960-06-11",
        endDate: null,
      },
      {
        id: "m2",
        personAId: "Peg",
        personBId: "Tom",
        kind: "married",
        startDate: "1950-06-12",
        endDate: null,
      },
      {
        id: "m3",
        personAId: "Joe",
        personBId: "Una",
        kind: "partners",
        startDate: "1990-06-13",
        endDate: null,
      },
    ],
  } as const;
  const events = [
    { id: "late", date: "2027-01-16", time: "19:30" },
    { id: "past", date: "2027-01-07", time: null },
    { id: "early", date: "2027-01-16", time: "11:00" },
    { id: "far", date: "2029-05-01", time: null },
  ];

  it("gives the events, the birthdays and the anniversaries in the order of the days", () => {
    const days = familyDays({ events, tree, from: "2027-01-08" });
    expect(
      days.map((day) =>
        day.kind === "event"
          ? `${day.date} ${day.event.id}`
          : day.kind === "birthday"
            ? `${day.date} ${day.name} ${day.age}`
            : `${day.date} ${day.names.join("+")} ${day.years}`,
      ),
    ).toEqual([
      "2027-01-16 early",
      "2027-01-16 late",
      "2027-01-16 Peg Daly 90",
      "2027-06-11 Peg+Joe 67",
      "2027-11-02 Joe Daly 92",
      // A child who is born in March 2027 has the first birthday in 2028, which is too far.
      "2029-05-01 far",
    ]);
  });

  it("puts a birthday on 29 February only in a leap year", () => {
    const leap = (from: string) =>
      familyDays({ events: [], tree, from }).find(
        (day) => day.kind === "birthday" && day.name === "Leap Daly",
      );
    expect(leap("2027-03-01")?.date).toBe("2028-02-29");
    expect(leap("2026-03-01")).toBeUndefined();
  });

  it("gives only the events when the tree is not there", () => {
    expect(familyDays({ events, tree: null, from: "2027-01-08" }).map((day) => day.kind)).toEqual([
      "event",
      "event",
      "event",
    ]);
  });
});
