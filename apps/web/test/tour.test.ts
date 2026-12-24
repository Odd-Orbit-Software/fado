import { describe, expect, it } from "vitest";
import { tourSteps } from "../src/features/tour/Tour.tsx";

describe("the steps of the tour", () => {
  it("opens each place of the menu, the page of a person and the page of the member", () => {
    const steps = tourSteps({ personPath: "/person/p-nora" });
    expect(steps.map((step) => step.path)).toEqual([
      "/",
      "/tree",
      "/person/p-nora",
      "/photos",
      "/stories",
      "/events",
      "/you",
    ]);
  });

  it("has no step for a person when the tree is empty", () => {
    const steps = tourSteps({ personPath: null });
    expect(steps.map((step) => step.path)).toEqual([
      "/",
      "/tree",
      "/photos",
      "/stories",
      "/events",
      "/you",
    ]);
  });

  it("keeps each text short, so the guide stays small on a phone", () => {
    for (const step of tourSteps({ personPath: "/person/p-nora" })) {
      expect(step.text.length, step.title).toBeLessThanOrEqual(100);
    }
  });
});
