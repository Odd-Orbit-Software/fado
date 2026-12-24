import { describe, expect, it } from "vitest";
import { isStoryPath, openStoryId } from "../src/features/stories/StoryPages.tsx";
import { byTime, namesWords, storyYear, whenWords } from "../src/features/stories/words.ts";

describe("byTime", () => {
  const story = (id: string, date: string | null, createdAt: string) => ({ id, date, createdAt });

  it("puts the oldest story first and the stories with no date last", () => {
    const order = byTime([
      story("none-late", null, "2026-12-30"),
      story("1976", "1976-08", "2026-12-21"),
      story("none-early", null, "2026-11-01"),
      story("1931", "1931", "2026-12-25"),
      story("1976-day", "1976-08-14", "2026-12-01"),
      story("1976-year", "1976", "2026-12-28"),
    ]);
    expect(order.map((one) => one.id)).toEqual([
      "1931",
      "1976-year",
      "1976",
      "1976-day",
      "none-early",
      "none-late",
    ]);
  });
});

describe("the words of a story", () => {
  it("gives the year and the date", () => {
    expect(storyYear({ date: "1976-08" })).toBe(1976);
    expect(storyYear({ date: null })).toBeNull();
    expect(whenWords({ date: "1976-08" })).toBe("August 1976");
    expect(whenWords({ date: null })).toBe("");
  });

  it("writes a list of names", () => {
    expect(namesWords([])).toBe("");
    expect(namesWords(["Peg"])).toBe("Peg");
    expect(namesWords(["Peg", "Mick"])).toBe("Peg and Mick");
    expect(namesWords(["Peg", "Mick", "Rose"])).toBe("Peg, Mick and Rose");
    expect(namesWords(["Peg", "Mick", "Rose", "Tom", "Una"])).toBe("Peg, Mick and 3 more");
  });
});

describe("the addresses of the stories", () => {
  it("knows the pages of the stories", () => {
    for (const path of [
      "/stories",
      "/stories/new",
      "/stories/new/with/p1",
      "/stories/s1",
      "/stories/s1/edit",
    ]) {
      expect(isStoryPath(path)).toBe(true);
    }
    expect(isStoryPath("/stories/s1/other")).toBe(false);
    expect(isStoryPath("/photos")).toBe(false);
  });

  it("finds the story of an address", () => {
    expect(openStoryId("/stories/s1")).toBe("s1");
    expect(openStoryId("/stories/s1/edit")).toBe("s1");
    expect(openStoryId("/stories/new")).toBeNull();
    expect(openStoryId("/stories/new/with/p1")).toBeNull();
    expect(openStoryId("/stories")).toBeNull();
  });
});
