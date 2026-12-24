import { describe, expect, it } from "vitest";
import { ordinalWord } from "../src/words.ts";

describe("ordinalWord", () => {
  it("gives a position in words", () => {
    expect(ordinalWord(1)).toBe("first");
    expect(ordinalWord(12)).toBe("twelfth");
    expect(ordinalWord(20)).toBe("twentieth");
    expect(ordinalWord(35)).toBe("thirty-fifth");
    expect(ordinalWord(40)).toBe("fortieth");
    expect(ordinalWord(90)).toBe("ninetieth");
    expect(ordinalWord(99)).toBe("ninety-ninth");
  });

  it("gives figures for a number that is not from 1 to 99", () => {
    expect(ordinalWord(100)).toBe("100th");
    expect(ordinalWord(101)).toBe("101st");
    expect(ordinalWord(112)).toBe("112th");
    expect(ordinalWord(0)).toBe("0th");
  });
});
