import { describe, expect, it } from "vitest";
import { wholeSizes } from "../src/features/tree/TreeDrawing.tsx";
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

describe("the whole drawing", () => {
  it("has the width of the page", () => {
    for (const [room, columns] of [
      [350, 27],
      [1032, 27],
      [350, 5.5],
      [300, 80],
    ] as const) {
      const size = wholeSizes(room, columns);
      expect(size.col * columns).toBeCloseTo(room);
      // Two trunks that are side by side do not touch.
      expect(48 * size.mark).toBeLessThan(size.col);
      expect(size.mark).toBeLessThanOrEqual(1);
    }
  });

  it("has the line across between a trunk and the next row", () => {
    for (const room of [300, 350, 700, 1032, 2400]) {
      const size = wholeSizes(room, 27);
      expect(size.row).toBeGreaterThanOrEqual(44);
      expect(size.across).toBeGreaterThan(size.belowOne);
      expect(size.across).toBeLessThan(size.row);
    }
  });
});
