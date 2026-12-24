import { storyExcerpt, storyPeople } from "@app/shared";
import type { PhotoView } from "../features/albums/words.ts";
import type { StorySummary, StoryView } from "../features/stories/words.ts";
import boat from "./samples/boat.webp";
import harbour from "./samples/dingle-1.webp";
import pier from "./samples/pier.webp";

/** The people on the sample tree who wrote the stories. */
const WRITERS: Record<string, string> = {
  "Peg Daly": "p-peg",
  "Seán McKinney": "p-sean",
  "Máire McKinney": "p-maire",
};

const story = (
  id: string,
  title: string,
  date: string | null,
  by: string,
  createdAt: string,
  body: string,
  mentions: [name: string, personId: string][],
  more: Partial<StoryView> = {},
): StoryView => ({
  id,
  title,
  date,
  body,
  mentions: mentions.map(([name, personId]) => ({ name, personId })),
  alsoPeople: [],
  ignoredNames: [],
  createdAt,
  createdByName: by,
  createdByPersonId: WRITERS[by] ?? null,
  updatedAt: createdAt,
  updatedByName: by,
  isChanged: false,
  versions: [],
  photos: [],
  recordings: [],
  recipes: [],
  ...more,
});

/**
 * A silent sound file of 75 seconds, as a WAV file. The preview has no real recording.
 * The browser makes it, so the site does not carry the bytes.
 */
function silence() {
  const rate = 8000;
  const samples = rate * 75;
  const bytes = new Uint8Array(44 + samples).fill(128, 44);
  const view = new DataView(bytes.buffer);
  const text = (at: number, word: string) =>
    bytes.set(
      Array.from(word, (letter) => letter.charCodeAt(0)),
      at,
    );
  text(0, "RIFF");
  view.setUint32(4, 36 + samples, true);
  text(8, "WAVEfmt ");
  view.setUint32(16, 16, true);
  // PCM, one channel, 8 bits for each sample.
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, "data");
  view.setUint32(40, samples, true);
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}
const SILENCE = typeof URL.createObjectURL === "function" ? silence() : "";

const photo = (
  id: string,
  url: string,
  [width, height]: [number, number],
  caption: string | null,
): PhotoView => ({
  id,
  smallUrl: url,
  fullUrl: url,
  width,
  height,
  caption,
  addedByName: "Peg Daly",
  createdAt: "2026-11-03T10:05:00Z",
});

/** The stories of the sample family. They are fiction, as the family is. */
export const SAMPLE_STORIES: StoryView[] = [
  story(
    "s-regatta",
    "How Tom met Kit at the Dingle regatta",
    "1931-08",
    "Peg Daly",
    "2026-11-02T19:20:00Z",
    `My father always said he went to the regatta in 1931 to see the boats and came home with a wife. That was not quite true, because it took him three more years to ask.

Tom was rowing in the last race of the day for the Dingle crew. They lost by a length. Kit was on the pier with her sisters from Ventry, and she laughed at him when he climbed out, because he had rowed the whole race with his cap on and it had not moved.

He asked her what was so funny. She told him. He walked her the six miles home to Ventry that evening, and then walked back to Dingle in the dark.

They were married in 1934. He kept the cap.`,
    [
      ["Tom", "p-tom"],
      ["Kit", "p-kit"],
    ],
    {
      photos: [
        photo("t-pier", pier, [609, 696], "The pier at Dingle, where Kit stood"),
        photo("t-boat", boat, [1000, 679], "A boat of the Dingle crew"),
        photo("t-harbour", harbour, [480, 480], null),
      ],
      recordings: [
        {
          id: "r-kit",
          name: "Peg tells how Nana Kit told it",
          url: SILENCE,
          addedByName: "Máire McKinney",
          createdAt: "2026-12-20T16:40:00Z",
        },
      ],
    },
  ),
  story(
    "s-creamery",
    "Peg’s first day at the creamery",
    "1954",
    "Máire McKinney",
    "2026-12-09T10:05:00Z",
    `Mam was seventeen when she started in the office at the creamery. Nana Kit made her wear a hat. Peg took it off at the end of the lane and put it in her bag, and Una, who was fourteen and walked with her as far as the school, promised not to tell.

Una told that same evening.

Mam kept the books there for five years. She says she can still add a column of figures faster than any machine, and nobody in the family has ever won that argument.`,
    [
      ["Nana Kit", "p-kit"],
      ["Peg", "p-peg"],
      ["Una", "p-una"],
    ],
    { alsoPeople: ["p-tom"] },
  ),
  story(
    "s-born",
    "The night Seán was born",
    "1961-08-03",
    "Peg Daly",
    "2026-10-18T16:40:00Z",
    `Joe had borrowed his father’s car for the week, and thank God he had. We left the house a little after midnight. Hannah stood at the door in her coat over her nightdress and told Joe to mind the bends.

He did not mind the bends. We were in Tralee in forty minutes.

Seán arrived at ten past four. Joe was asleep in a chair in the corridor with his hat over his face, and the nurse had to shake him twice.`,
    [
      ["Joe", "p-joe"],
      ["Hannah", "p-hannah"],
      ["Seán", "p-sean"],
    ],
    { alsoPeople: ["p-peg", "p-michael"] },
  ),
  story(
    "s-hay",
    "The summer the hay shed burned",
    "1976-08",
    "Seán McKinney",
    "2026-12-21T21:15:00Z",
    `Everybody remembers the summer of 1976 for the heat. We remember it for the hay shed.

I was fifteen and Máire was twelve. We had been at the bog all day with Dad, and Grandad Michael had stayed at home because of his chest. When we came over the hill in the evening, the shed was already gone. There was only the iron frame, and the smoke going straight up, because there was no wind at all.

Mam was standing in the yard with a bucket in each hand. She had carried water from the pump for two hours on her own. She did not say one word to any of us. She put the buckets down and went in and made the tea.

For years the story was that a tramp had slept in the shed. It was Máire who finally told me, at Dad’s funeral, that Grandad Michael had gone out that afternoon to look at the hay with the lamp, in broad daylight, because he did not trust his eyes any more. Joe knew. Peg knew. Nobody ever said it to the old man.

We built the new shed in September. It is still there.`,
    [
      ["Máire", "p-maire"],
      ["Grandad Michael", "p-michael"],
      ["Joe", "p-joe"],
      ["Peg", "p-peg"],
      ["Dad", "p-joe"],
      ["Mam", "p-peg"],
    ],
    {
      alsoPeople: ["p-sean"],
      isChanged: true,
      updatedAt: "2027-01-03T11:30:00Z",
      updatedByName: "Máire McKinney",
      versions: [
        {
          id: "v2",
          title: "The summer the hay shed burned",
          writtenAt: "2026-12-22T09:00:00Z",
          writtenByName: "Seán McKinney",
        },
        {
          id: "v1",
          title: "The hay shed",
          writtenAt: "2026-12-21T21:15:00Z",
          writtenByName: "Seán McKinney",
        },
      ],
    },
  ),
  story(
    "s-match",
    "The Munster final and the borrowed tractor",
    "1982-07",
    "Ned Daly",
    "2026-12-28T13:00:00Z",
    `I was fourteen. Uncle Joe said he would take me and Seán to Killarney for the match, and then the car would not start.

So we went on the tractor. Twenty-two miles. Joe drove, and Seán and I stood on the back and held on.

We missed the first half. Kerry won anyway.`,
    [
      ["Joe", "p-joe"],
      ["Seán", "p-sean"],
    ],
    { alsoPeople: ["p-ned"] },
  ),
  story(
    "s-bread",
    "Granny Hannah’s brown bread",
    null,
    "Máire McKinney",
    "2026-12-30T08:45:00Z",
    `Nobody has the recipe, because there never was one. Hannah measured the flour with her hand and the buttermilk with her eye.

I stood beside her at the table more times than I can count. I can make it look right. I have never made it taste right.`,
    [["Hannah", "p-hannah"]],
    {
      alsoPeople: ["p-maire"],
      recipes: [{ id: "r-bread", title: "Brown bread, as near as I can make it" }],
    },
  ),
];

/** The list of stories that the pages show, the newest first, as the server gives it. */
export const SAMPLE_STORY_LIST: StorySummary[] = SAMPLE_STORIES.map((one) => ({
  id: one.id,
  title: one.title,
  date: one.date,
  excerpt: storyExcerpt(one.body),
  people: storyPeople(one),
  createdByName: one.createdByName,
  createdAt: one.createdAt,
})).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
