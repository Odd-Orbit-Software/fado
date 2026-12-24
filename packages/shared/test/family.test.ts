import { describe, expect, it } from "vitest";
import { familyInitials } from "../src/family.ts";

describe("familyInitials", () => {
  it("gives one letter for one family name", () => {
    expect(familyInitials("The McKinney Family")).toBe("M");
  });

  it("gives one letter for each part of a double name", () => {
    expect(familyInitials("The Kelly-Byrne Family")).toBe("KB");
    expect(familyInitials("Kelly & Byrne")).toBe("KB");
  });

  it("keeps a letter that has an accent", () => {
    expect(familyInitials("The Ó Súilleabháin Family")).toBe("ÓS");
    expect(familyInitials("Familie Øster\u00e5s")).toBe("FØ");
  });

  it("gives 3 letters at most", () => {
    expect(familyInitials("The Ryan Walsh Doyle Nolan Family")).toBe("RWD");
  });

  it("makes each letter a capital letter", () => {
    expect(familyInitials("the van der berg family")).toBe("VDB");
  });

  it("uses the words of the name if the name has only usual words", () => {
    expect(familyInitials("The Family")).toBe("TF");
  });

  it("does not use a word that starts with a number or a sign", () => {
    expect(familyInitials("The 3 Kellys (Cork)")).toBe("K");
  });

  it("gives no letters for a name with no letters", () => {
    expect(familyInitials("")).toBe("");
    expect(familyInitials("1916")).toBe("");
  });
});
