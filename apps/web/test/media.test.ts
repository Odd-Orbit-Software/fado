import { describe, expect, it } from "vitest";
import { nameFromFile, sizeWords } from "../src/features/people/PersonMedia.tsx";

describe("sizeWords", () => {
  it("writes the size of a file in KB or MB", () => {
    expect(sizeWords(200)).toBe("1 KB");
    expect(sizeWords(348_000)).toBe("340 KB");
    expect(sizeWords(2_310_000)).toBe("2.2 MB");
    expect(sizeWords(24 * 1024 * 1024)).toBe("24 MB");
  });
});

describe("nameFromFile", () => {
  it("makes a name that a person can read", () => {
    expect(nameFromFile("birth_certificate-1937.pdf")).toBe("birth certificate 1937");
    expect(nameFromFile("Letter from Una.JPEG")).toBe("Letter from Una");
    expect(nameFromFile("scan")).toBe("scan");
  });
});
