import { describe, expect, it } from "vitest";
import { isEventPath, openEventId } from "../src/features/events/EventPages.tsx";
import {
  type EventSummary,
  eventLine,
  homeEvents,
  monthWords,
  nameList,
  weekdayWords,
} from "../src/features/events/words.ts";

const event = (more: Partial<EventSummary> = {}): EventSummary => ({
  id: "e1",
  title: "Peg’s 90th birthday",
  date: "2027-01-16",
  time: "15:00",
  place: "Dingle",
  details: "",
  goingCount: 4,
  myAnswer: null,
  ...more,
});

describe("the words of an event", () => {
  it("writes the line of an event in a list", () => {
    expect(eventLine(event())).toBe("3 pm. Dingle. 4 members are going.");
    expect(eventLine(event({ myAnswer: true }))).toBe("3 pm. Dingle. You and 3 more are going.");
    expect(eventLine(event({ myAnswer: true, goingCount: 1, time: null }))).toBe(
      "Dingle. You are going.",
    );
    expect(eventLine(event({ myAnswer: false, goingCount: 1, place: "" }))).toBe(
      "3 pm. You are not going. 1 member is going.",
    );
    expect(eventLine(event({ time: null, place: "", goingCount: 0 }))).toBe("");
  });

  it("writes months, days and lists of names", () => {
    expect(monthWords("2027-03-01", "2027-01-08")).toBe("March");
    expect(monthWords("2028-01-01", "2027-01-08")).toBe("January 2028");
    expect(weekdayWords("2027-01-16")).toBe("Sat");
    expect(nameList([])).toBe("");
    expect(nameList(["Nora"])).toBe("Nora");
    expect(nameList(["Nora", "Seán", "Peg"])).toBe("Nora, Seán and Peg");
  });
});

describe("the events of the home page", () => {
  const birthday = (date: string) => ({
    date,
    lead: {
      when: "Saturday",
      name: "Peg Daly turns 90",
      text: "",
      trunk: { id: "p", rings: 89, label: "" },
    },
  });
  const events = [
    event({ id: "old", date: "2027-01-02" }),
    event(),
    event({ id: "e2", title: "Dinner", date: "2027-01-24", time: null }),
  ];
  const home = (more: object) =>
    homeEvents({ events, today: "2027-01-08", birthday: null, onAnswer() {}, ...more });

  it("leads with the next event and lists the events after it", () => {
    const { lead, rows } = home({});
    expect(lead).toMatchObject({
      when: "Saturday 16 January at 3 pm",
      name: "Peg’s 90th birthday",
      text: "Dingle. 4 members are going.",
      trunk: null,
      to: "/events/e1",
      answer: null,
    });
    expect(rows).toEqual([{ id: "e2", name: "Dinner", when: "Sunday 24 January" }]);
  });

  it("leads with the birthday when that comes first", () => {
    const { lead, rows } = home({ birthday: birthday("2027-01-10") });
    expect(lead?.name).toBe("Peg Daly turns 90");
    expect(rows.map((row) => row.id)).toEqual(["e1", "e2"]);
  });

  it("keeps the trunk for an event on the day of the birthday", () => {
    const { lead } = home({ birthday: birthday("2027-01-16") });
    expect(lead).toMatchObject({
      name: "Peg’s 90th birthday",
      text: "Dingle. 4 members are going. Peg Daly turns 90.",
      trunk: { id: "p" },
    });
  });

  it("has no lead with no event and no birthday", () => {
    expect(homeEvents({ events: [], today: "2027-01-08", birthday: null, onAnswer() {} })).toEqual({
      lead: null,
      rows: [],
    });
  });
});

describe("the addresses of the events", () => {
  it("knows the pages of the events", () => {
    for (const path of ["/events", "/events/new", "/events/e1", "/events/e1/edit"]) {
      expect(isEventPath(path)).toBe(true);
    }
    expect(isEventPath("/events/e1/other")).toBe(false);
    expect(openEventId("/events/e1")).toBe("e1");
    expect(openEventId("/events/e1/edit")).toBe("e1");
    expect(openEventId("/events/new")).toBeNull();
    expect(openEventId("/events")).toBeNull();
  });
});
