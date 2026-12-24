import { buildKinGraph, describeKinship, findKinship, yearOf } from "@app/shared";
import { describe, expect, it } from "vitest";
import { makeSeedFamily } from "../src/seed/family.ts";

const family = makeSeedFamily();
const byId = new Map(family.people.map((person) => [person.id, person]));
const birthYear = (id: string) => yearOf(byId.get(id)?.birthDate ?? "0000");

describe("the seed family", () => {
  it("has five generations and about sixty people", () => {
    expect(new Set(family.people.map((person) => person.generation))).toEqual(
      new Set([0, 1, 2, 3, 4]),
    );
    expect(family.people.length).toBeGreaterThanOrEqual(45);
    expect(family.people.length).toBeLessThanOrEqual(90);
  });

  it("gives the same names and dates each time", () => {
    const facts = (people: typeof family.people) =>
      people.map(({ givenName, familyName, birthDate, deathDate }) => [
        givenName,
        familyName,
        birthDate,
        deathDate,
      ]);
    expect(facts(makeSeedFamily().people)).toEqual(facts(family.people));
  });

  it("gives each child two parents who are old enough", () => {
    const parentsOf = Map.groupBy(family.parentLinks, (link) => link.childId);
    expect(parentsOf.size).toBe(family.people.length - family.partnerships.length - 1);
    for (const [childId, links] of parentsOf) {
      expect(links).toHaveLength(2);
      for (const link of links) {
        expect(birthYear(childId) - birthYear(link.parentId)).toBeGreaterThanOrEqual(17);
      }
    }
  });

  it("has no person who dies before their birth or is alive past 100", () => {
    for (const person of family.people) {
      const born = yearOf(person.birthDate ?? "0000");
      if (person.deathDate !== null) {
        expect(person.isLiving).toBe(false);
        expect(yearOf(person.deathDate)).toBeGreaterThan(born);
      }
      if (person.isLiving) {
        expect(2026 - born).toBeLessThan(100);
      }
    }
  });

  it("keeps the order of each couple that the database needs", () => {
    for (const couple of family.partnerships) {
      expect(couple.personAId < couple.personBId).toBe(true);
    }
  });

  it("connects the youngest generation to the founder", () => {
    const graph = buildKinGraph(family);
    const founder = family.people.find(
      (person) => person.generation === 0 && person.familyName === "Brennan",
    );
    const youngest = family.people.find((person) => person.generation === 4);
    expect(founder).toBeDefined();
    expect(youngest).toBeDefined();
    const kinship = findKinship(graph, youngest?.id ?? "", founder?.id ?? "");
    expect(kinship && describeKinship(kinship, "male")).toBe("great-great-grandfather");
  });
});
