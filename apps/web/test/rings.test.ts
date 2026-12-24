import { describe, expect, it } from "vitest";
import { growTrunk, radiusAt, ringPath, ringPoint } from "../src/ui/rings.ts";

describe("growTrunk", () => {
  it("gives one ring for each year", () => {
    expect(growTrunk({ rings: 89, seed: 3, radius: 160 })).toHaveLength(89);
    expect(growTrunk({ rings: 0, seed: 3, radius: 160 })).toHaveLength(0);
  });

  it("gives the same trunk for the same seed, and a different trunk for a different seed", () => {
    const first = growTrunk({ rings: 30, seed: 7, radius: 100 });
    const again = growTrunk({ rings: 30, seed: 7, radius: 100 });
    const other = growTrunk({ rings: 30, seed: 8, radius: 100 });
    expect(Array.from(first[29] ?? [])).toEqual(Array.from(again[29] ?? []));
    expect(Array.from(first[29] ?? [])).not.toEqual(Array.from(other[29] ?? []));
  });

  it("never lets two rings cross, for many seeds", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const trunk = growTrunk({ rings: 95, seed, radius: 150 });
      let least = Number.POSITIVE_INFINITY;
      for (let i = 1; i < trunk.length; i++) {
        const inner = trunk[i - 1] ?? new Float64Array(0);
        const outer = trunk[i] ?? new Float64Array(0);
        for (let j = 0; j < outer.length; j++) {
          least = Math.min(least, (outer[j] ?? 0) - (inner[j] ?? 0));
        }
      }
      expect(least).toBeGreaterThan(0);
    }
  });

  it("gives the last ring the mean radius that the caller asked for", () => {
    const bark = growTrunk({ rings: 60, seed: 11, radius: 120 })[59] ?? new Float64Array(0);
    const mean = bark.reduce((sum, r) => sum + r, 0) / bark.length;
    expect(mean).toBeCloseTo(120, 6);
  });

  it("gives circles when the wobble is 0", () => {
    const bark =
      growTrunk({ rings: 20, seed: 5, radius: 80, wobble: 0 })[19] ?? new Float64Array(0);
    expect(Math.max(...bark) - Math.min(...bark)).toBeLessThan(1e-9);
  });

  it("stays near to a circle, so that a trunk does not look like an island", () => {
    for (let seed = 1; seed <= 40; seed++) {
      const bark = growTrunk({ rings: 89, seed, radius: 100 })[88] ?? new Float64Array(0);
      expect(Math.max(...bark)).toBeLessThan(135);
      expect(Math.min(...bark)).toBeGreaterThan(65);
    }
  });
});

describe("ring geometry", () => {
  const ring = new Float64Array([10, 20, 10, 20]);

  it("finds the radius between two points of a ring", () => {
    expect(radiusAt(ring, 0)).toBe(10);
    expect(radiusAt(ring, Math.PI / 4)).toBeCloseTo(15);
    expect(radiusAt(ring, -Math.PI / 2)).toBeCloseTo(20);
  });

  it("finds a point on a ring, and a point outside it", () => {
    const [x, y] = ringPoint(ring, 0, 100, 50, 5);
    expect(x).toBeCloseTo(115);
    expect(y).toBeCloseTo(50);
  });

  it("draws a ring as one closed path", () => {
    const path = ringPath(new Float64Array(8).fill(10), 20, 20);
    expect(path.startsWith("M")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);
    expect(path.match(/Q/g)).toHaveLength(8);
  });
});
