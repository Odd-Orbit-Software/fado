import { describe, expect, it } from "vitest";
import { type Chart, chartStarts, drawChart, firstChartStart, lineOf } from "../src/chart.ts";
import type { TreeData, TreePerson } from "../src/lifeline.ts";

const person = (
  id: string,
  birthDate: string | null,
  sex: TreePerson["sex"] = null,
): TreePerson => ({
  id,
  givenName: id,
  familyName: null,
  birthFamilyName: null,
  knownAs: null,
  sex,
  birthDate,
  birthPlace: null,
  deathDate: null,
  deathPlace: null,
  isLiving: true,
});
const children = (parents: string[], kids: string[]) =>
  parents.flatMap((parentId) =>
    kids.map((childId) => ({ parentId, childId, kind: "birth" as const })),
  );
const couple = (a: string, b: string, startDate: string | null = null) => ({
  id: `${a}+${b}`,
  personAId: a,
  personBId: b,
  kind: "married" as const,
  startDate,
  endDate: null,
});

/**
 * Tom and Kit have Peg and Una. Michael and Hannah have Joe. Peg and Joe have Sean and Maire.
 * Una has Ned. Sean and Brigid have Nora and Conor. Nora and Luca have Aoife. Ada has no family.
 */
const tree: TreeData = {
  people: [
    person("tom", "1908", "male"),
    person("kit", "1910", "female"),
    person("michael", "1905", "male"),
    person("hannah", "1909", "female"),
    person("peg", "1937", "female"),
    person("joe", "1935", "male"),
    person("una", "1940", "female"),
    person("sean", "1961", "male"),
    person("brigid", "1963", "female"),
    person("maire", "1964", "female"),
    person("ned", "1968", "male"),
    person("nora", "1990", "female"),
    person("luca", "1989", "male"),
    person("conor", "1992", "male"),
    person("aoife", "2019", "female"),
    person("ada", "1950", "female"),
  ],
  parentLinks: [
    ...children(["tom", "kit"], ["peg", "una"]),
    ...children(["michael", "hannah"], ["joe"]),
    ...children(["peg", "joe"], ["sean", "maire"]),
    ...children(["una"], ["ned"]),
    ...children(["sean", "brigid"], ["nora", "conor"]),
    ...children(["nora", "luca"], ["aoife"]),
  ],
  partnerships: [
    couple("kit", "tom"),
    couple("hannah", "michael"),
    couple("joe", "peg"),
    couple("brigid", "sean"),
    couple("luca", "nora"),
  ],
};

const at = (chart: Chart, id: string) => {
  const found = chart.people.find((one) => one.id === id);
  if (found === undefined) {
    throw new Error(`${id} is not in the drawing.`);
  }
  return found;
};

/** Each person is one time in the drawing, and no two people are in the same place. */
function expectTidy(chart: Chart) {
  const ids = chart.people.map((one) => one.id);
  expect(new Set(ids).size).toBe(ids.length);
  for (const one of chart.people) {
    expect(one.x).toBeGreaterThanOrEqual(0.5);
    expect(one.x).toBeLessThanOrEqual(chart.columns - 0.5 + 1e-6);
    expect(one.row).toBeLessThan(chart.rows);
    for (const other of chart.people) {
      if (other !== one && other.row === one.row) {
        expect(Math.abs(other.x - one.x)).toBeGreaterThanOrEqual(1 - 1e-6);
      }
    }
  }
  for (const line of chart.lines) {
    if (line.kind === "descent") {
      expect(line.toRow).toBe(line.fromRow + 1);
      expect(at(chart, line.childId).x).toBeCloseTo(line.toX);
    } else {
      expect(at(chart, line.a).row).toBe(line.row);
      expect(at(chart, line.b).row).toBe(line.row);
      expect(line.x2).toBeGreaterThan(line.x1);
    }
  }
}

describe("the drawing of the tree", () => {
  it("puts the descendants of the start below, one generation in each row", () => {
    const chart = drawChart(tree, "tom");
    if (chart === null) {
      throw new Error("No drawing.");
    }
    expectTidy(chart);
    expect(chart.rows).toBe(5);
    expect(at(chart, "tom")).toMatchObject({ row: 0, role: "start" });
    expect(at(chart, "kit")).toMatchObject({ row: 0, role: "partner" });
    expect(at(chart, "peg")).toMatchObject({ row: 1, role: "line" });
    expect(at(chart, "joe")).toMatchObject({ row: 1, role: "partner" });
    expect(at(chart, "sean").row).toBe(2);
    expect(at(chart, "nora").row).toBe(3);
    expect(at(chart, "aoife").row).toBe(4);
    // Two partners are side by side.
    expect(Math.abs(at(chart, "peg").x - at(chart, "joe").x)).toBeCloseTo(1);
    // The older child is on the left.
    expect(at(chart, "peg").x).toBeLessThan(at(chart, "una").x);
    // The parents of Joe and the person with no family are not in this drawing.
    expect(chart.missingIds).toEqual(["michael", "hannah", "ada"]);
  });

  it("starts the line to the children between two parents, and below one parent", () => {
    const chart = drawChart(tree, "tom");
    if (chart === null) {
      throw new Error("No drawing.");
    }
    const toSean = chart.lines.find((line) => line.kind === "descent" && line.childId === "sean");
    expect(toSean).toMatchObject({ solo: false, parentIds: ["peg", "joe"] });
    expect(toSean).toMatchObject({ fromX: (at(chart, "peg").x + at(chart, "joe").x) / 2 });
    const toNed = chart.lines.find((line) => line.kind === "descent" && line.childId === "ned");
    expect(toNed).toMatchObject({ solo: true, parentIds: ["una"], fromX: at(chart, "una").x });
    // One child is below the parent.
    expect(at(chart, "ned").x).toBeCloseTo(at(chart, "una").x);
  });

  it("marks a partner whose parents are on the tree but not in the drawing", () => {
    const chart = drawChart(tree, "tom");
    if (chart === null) {
      throw new Error("No drawing.");
    }
    expect(at(chart, "joe").hasHiddenParents).toBe(true);
    expect(at(chart, "brigid").hasHiddenParents).toBe(false);
    expect(at(chart, "peg").hasHiddenParents).toBe(false);
  });

  it("puts the ancestors of the start above, the father on the left", () => {
    const chart = drawChart(tree, "nora");
    if (chart === null) {
      throw new Error("No drawing.");
    }
    expectTidy(chart);
    expect(chart.rows).toBe(5);
    expect(at(chart, "nora")).toMatchObject({ row: 3, role: "start" });
    expect(at(chart, "sean")).toMatchObject({ row: 2, role: "ancestor" });
    expect(at(chart, "brigid").row).toBe(2);
    expect(at(chart, "peg").row).toBe(1);
    expect(at(chart, "tom").row).toBe(0);
    expect(at(chart, "michael").row).toBe(0);
    expect(at(chart, "aoife")).toMatchObject({ row: 4, role: "line" });
    expect(at(chart, "sean").x).toBeLessThan(at(chart, "brigid").x);
    expect(at(chart, "joe").x).toBeLessThan(at(chart, "peg").x);
    // A person is below the middle of the two parents.
    expect(at(chart, "nora").x).toBeCloseTo((at(chart, "sean").x + at(chart, "brigid").x) / 2);
    expect(at(chart, "sean").x).toBeCloseTo((at(chart, "joe").x + at(chart, "peg").x) / 2);
    // Two parents are side by side when the grandparents above them have room.
    expect(at(chart, "brigid").x - at(chart, "sean").x).toBeCloseTo(1);
    expect(at(chart, "peg").x - at(chart, "joe").x).toBeGreaterThan(1.5);
    // The brother, the aunt and the cousins are not ancestors or descendants.
    expect([...chart.missingIds].sort()).toEqual(["ada", "conor", "maire", "ned", "una"]);
    expect(chart.people.every((one) => !one.hasHiddenParents)).toBe(true);
  });

  it("puts a person with two partners between them", () => {
    const two: TreeData = {
      people: [
        person("ann", "1950", "female"),
        person("bob", "1948", "male"),
        person("cal", "1952", "male"),
        person("dee", "1975", "female"),
        person("eve", "1985", "female"),
        person("fay", "1990", "female"),
      ],
      parentLinks: [
        ...children(["ann", "bob"], ["dee"]),
        ...children(["ann", "cal"], ["eve"]),
        ...children(["ann"], ["fay"]),
      ],
      partnerships: [couple("ann", "bob", "1970"), couple("ann", "cal", "1982")],
    };
    const chart = drawChart(two, "ann");
    if (chart === null) {
      throw new Error("No drawing.");
    }
    expectTidy(chart);
    expect(at(chart, "bob").x).toBeLessThan(at(chart, "ann").x);
    expect(at(chart, "ann").x).toBeLessThan(at(chart, "cal").x);
    // The children are in the order of their parents.
    expect(at(chart, "dee").x).toBeLessThan(at(chart, "fay").x);
    expect(at(chart, "fay").x).toBeLessThan(at(chart, "eve").x);
    expect(chart.lines.filter((line) => line.kind === "couple")).toHaveLength(2);
    expect(chart.missingIds).toEqual([]);
  });

  it("draws a person one time when two cousins are a couple, and stops at a loop", () => {
    const cousins: TreeData = {
      people: [
        person("gran", "1900", "female"),
        person("a", "1925"),
        person("b", "1927"),
        person("a1", "1950"),
        person("b1", "1952"),
        person("kid", "1975"),
      ],
      parentLinks: [
        ...children(["gran"], ["a", "b"]),
        ...children(["a"], ["a1"]),
        ...children(["b"], ["b1"]),
        ...children(["a1", "b1"], ["kid"]),
        // Bad data: the child is a parent of the grandmother.
        { parentId: "kid", childId: "gran", kind: "birth" },
      ],
      partnerships: [couple("a1", "b1")],
    };
    const chart = drawChart(cousins, "a");
    if (chart === null) {
      throw new Error("No drawing.");
    }
    expectTidy(chart);
    expect(chart.people.map((one) => one.id).sort()).toEqual(
      [...cousins.people.map((one) => one.id)].sort(),
    );
    const all = drawChart(cousins, "gran");
    if (all === null) {
      throw new Error("No drawing.");
    }
    expectTidy(all);
  });

  it("puts a family below a neighbour who has no children, to keep the drawing narrow", () => {
    const wide: TreeData = {
      people: [
        person("root", "1900"),
        person("a", "1925"),
        person("b", "1927"),
        person("b1", "1950"),
        person("b2", "1952"),
        person("b3", "1954"),
        person("b4", "1956"),
        person("c", "1929"),
      ],
      parentLinks: [
        ...children(["root"], ["a", "b", "c"]),
        ...children(["b"], ["b1", "b2", "b3", "b4"]),
      ],
      partnerships: [],
    };
    const chart = drawChart(wide, "root");
    if (chart === null) {
      throw new Error("No drawing.");
    }
    expectTidy(chart);
    // The three children are side by side. The four grandchildren are below the three.
    expect(at(chart, "b").x - at(chart, "a").x).toBeCloseTo(1.3);
    expect(at(chart, "c").x - at(chart, "b").x).toBeCloseTo(1.3);
    expect(at(chart, "b").x).toBeCloseTo((at(chart, "b1").x + at(chart, "b4").x) / 2);
    expect(at(chart, "root").x).toBeCloseTo(at(chart, "b").x);
    expect(at(chart, "b1").x).toBeCloseTo(0.5);
    expect(chart.columns).toBeCloseTo(4.9);
  });

  it("gives no drawing for a person who is not on the tree", () => {
    expect(drawChart(tree, "nobody")).toBeNull();
  });

  it("gives the same drawing each time", () => {
    const shuffled: TreeData = {
      people: [...tree.people].reverse(),
      parentLinks: [...tree.parentLinks].reverse(),
      partnerships: [...tree.partnerships].reverse(),
    };
    expect(drawChart(shuffled, "tom")).toEqual(drawChart(tree, "tom"));
  });
});

describe("the starts of a drawing", () => {
  it("lists each person with children and no parents, the largest family first", () => {
    // Two such people who are partners are one start. Brigid and Luca came into the family:
    // the drawing of the family of their partners shows them.
    expect(chartStarts(tree)).toEqual([
      { ids: ["tom", "kit"], descendants: 8 },
      { ids: ["michael", "hannah"], descendants: 6 },
    ]);
  });

  it("starts the first drawing from the ancestor of the member with the largest family", () => {
    expect(firstChartStart(tree, "nora")).toBe("tom");
    expect(firstChartStart(tree, "joe")).toBe("michael");
    // Brigid has no parents on the tree. The largest drawing that shows Brigid is that of Tom.
    expect(firstChartStart(tree, "brigid")).toBe("tom");
    expect(firstChartStart(tree, null)).toBe("tom");
    // A member with no ancestors and no children starts from that member.
    expect(firstChartStart(tree, "ada")).toBe("ada");
    expect(firstChartStart({ people: [], parentLinks: [], partnerships: [] }, null)).toBeNull();
  });

  it("gives a person and all the ancestors", () => {
    expect([...lineOf(tree, "sean")].sort()).toEqual(
      ["hannah", "joe", "kit", "michael", "peg", "sean", "tom"].sort(),
    );
    expect(lineOf(tree, "nobody").size).toBe(0);
  });
});
