import { describe, expect, it } from "vitest";
import { isTreePath } from "../src/features/tree/TreePages.tsx";

describe("the addresses of the tree", () => {
  it("knows the drawing, the lists and the drawing from one person", () => {
    for (const path of ["/tree", "/tree/list", "/tree/add", "/tree/from/p1", "/person/p1"]) {
      expect(isTreePath(path)).toBe(true);
    }
    expect(isTreePath("/tree/from")).toBe(false);
    expect(isTreePath("/tree/from/p1/more")).toBe(false);
    expect(isTreePath("/tree/other")).toBe(false);
    expect(isTreePath("/stories")).toBe(false);
  });
});
