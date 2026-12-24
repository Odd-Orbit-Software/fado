import type { TreePerson } from "@app/shared";
import { describe, expect, it } from "vitest";
import {
  isRecipeAskPath,
  isRecipePath,
  openRecipeId,
} from "../src/features/recipes/RecipePages.tsx";
import { byCook, makesWords } from "../src/features/recipes/words.ts";

const person = (id: string, givenName: string, birthDate: string | null): TreePerson => ({
  id,
  givenName,
  familyName: "Daly",
  birthFamilyName: null,
  knownAs: null,
  sex: null,
  birthDate,
  birthPlace: null,
  deathDate: null,
  deathPlace: null,
  isLiving: true,
});

describe("the addresses of the recipes", () => {
  it("knows the pages of the recipes", () => {
    for (const path of [
      "/recipes",
      "/recipes/new",
      "/recipes/new/of/p1",
      "/recipes/ask",
      "/recipes/ask/p1",
      "/recipes/r1",
      "/recipes/r1/edit",
      "/recipes/r1/cook",
      "/recipes/r1/photo/f1",
    ]) {
      expect(isRecipePath(path), path).toBe(true);
    }
    for (const path of ["/recipe", "/recipes/r1/print", "/recipes/r1/photo", "/stories/r1"]) {
      expect(isRecipePath(path), path).toBe(false);
    }
    expect(isRecipeAskPath("/recipes/ask/p1")).toBe(true);
    expect(isRecipeAskPath("/recipes/r1")).toBe(false);
  });

  it("finds the recipe that a page is about", () => {
    expect(openRecipeId("/recipes/r1")).toBe("r1");
    expect(openRecipeId("/recipes/r1/cook")).toBe("r1");
    expect(openRecipeId("/recipes/r1/photo/f1")).toBe("r1");
    // The list and the forms are about no recipe.
    expect(openRecipeId("/recipes")).toBeNull();
    expect(openRecipeId("/recipes/new")).toBeNull();
    expect(openRecipeId("/recipes/new/of/p1")).toBeNull();
    expect(openRecipeId("/recipes/ask")).toBeNull();
    expect(openRecipeId("/recipes/ask/p1")).toBeNull();
  });
});

describe("byCook", () => {
  const people = [
    person("peg", "Peg", "1937-01-16"),
    person("kit", "Kit", "1910"),
    person("una", "Una", null),
  ];
  const recipe = (title: string, personId: string | null) => ({ title, personId });

  it("puts the recipes below the person, the oldest person first", () => {
    const groups = byCook(
      [
        recipe("Tart", "peg"),
        recipe("Stew", null),
        recipe("Pudding", "kit"),
        recipe("Bread", "peg"),
        recipe("Jam", "una"),
        // The person of this recipe is not on the tree now.
        recipe("Soup", "gone"),
      ],
      people,
    );
    expect(
      groups.map((group) => [group.person?.id ?? null, group.recipes.map((one) => one.title)]),
    ).toEqual([
      ["kit", ["Pudding"]],
      ["peg", ["Bread", "Tart"]],
      // A person with no date of birth is after the people with a date.
      ["una", ["Jam"]],
      [null, ["Soup", "Stew"]],
    ]);
    expect(byCook([], people)).toEqual([]);
  });
});

describe("makesWords", () => {
  it("says how much a recipe makes, or nothing", () => {
    expect(makesWords("One loaf")).toBe("Makes: One loaf");
    expect(makesWords("")).toBe("");
  });
});
