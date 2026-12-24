import type { EventSummary, EventView } from "../features/events/words.ts";

const MEMBERS = [
  "Aoife McKinney",
  "Brigid Walsh",
  "Conor McKinney",
  "Máire McKinney",
  "Nora McKinney",
  "Peg Daly",
  "Seán McKinney",
];

const event = (
  id: string,
  title: string,
  date: string,
  time: string | null,
  place: string,
  details: string,
  by: string,
  going: string[],
  notGoing: string[] = [],
): EventView => ({
  id,
  title,
  date,
  time,
  place,
  details,
  createdAt: "2026-12-28T10:00:00Z",
  createdByName: by,
  myAnswer: going.includes("Nora McKinney")
    ? true
    : notGoing.includes("Nora McKinney")
      ? false
      : null,
  going,
  notGoing,
  noAnswer: MEMBERS.filter((name) => !going.includes(name) && !notGoing.includes(name)),
});

/** The events of the sample family. Today is 8 January 2027 in the preview. They are fiction. */
export const SAMPLE_EVENTS: EventView[] = [
  event(
    "e-clear",
    "Clearing the attic at the farm",
    "2026-11-14",
    "10:00",
    "The farm, Lispole",
    "",
    "Seán McKinney",
    ["Seán McKinney", "Nora McKinney", "Conor McKinney"],
    ["Máire McKinney"],
  ),
  event(
    "e-peg",
    "Peg’s 90th birthday",
    "2027-01-16",
    "15:00",
    "The Skellig Hotel, Dingle",
    "Dinner is at five. Before that there is tea, and Peg wants to see everybody.\n\nBring old photos if you have them. Máire will scan them for the albums.",
    "Máire McKinney",
    ["Máire McKinney", "Seán McKinney", "Brigid Walsh", "Peg Daly"],
    ["Aoife McKinney"],
  ),
  event("e-dinner", "Sunday dinner at Seán’s", "2027-01-24", "13:30", "", "", "Seán McKinney", [
    "Seán McKinney",
    "Brigid Walsh",
    "Nora McKinney",
  ]),
  event(
    "e-walk",
    "The walk to Mount Brandon",
    "2027-03-20",
    null,
    "Meet at the car park in Faha",
    "We go only if the weather is good. Conor decides on the Friday.",
    "Conor McKinney",
    ["Conor McKinney"],
  ),
  event(
    "e-week",
    "The week in Dingle",
    "2027-07-31",
    null,
    "The house on the Mall, Dingle",
    "The house has six beds. Say early if you come.",
    "Nora McKinney",
    ["Nora McKinney", "Seán McKinney", "Brigid Walsh", "Conor McKinney", "Aoife McKinney"],
  ),
];

export const SAMPLE_EVENT_LIST: EventSummary[] = SAMPLE_EVENTS.map((one) => ({
  id: one.id,
  title: one.title,
  date: one.date,
  time: one.time,
  place: one.place,
  details: one.details,
  goingCount: one.going.length,
  myAnswer: one.myAnswer,
}));
