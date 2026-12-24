import { describe, expect, it } from "vitest";
import { recipeExcerpt, recipeFieldsSchema, recipeLines } from "../src/recipe.ts";

describe("recipeLines", () => {
  it("gives one entry for each line with text", () => {
    expect(recipeLines("450 g flour\n\n  1 tsp salt  \r\n400 ml buttermilk\n")).toEqual([
      "450 g flour",
      "1 tsp salt",
      "400 ml buttermilk",
    ]);
    expect(recipeLines("  \n\n")).toEqual([]);
  });

  it("removes the sign or the number at the start of a line", () => {
    expect(recipeLines("- flour\n• salt\n* soda\n1. Mix.\n2) Bake.\nStep 3: Eat.")).toEqual([
      "flour",
      "salt",
      "soda",
      "Mix.",
      "Bake.",
      "Eat.",
    ]);
  });

  it("keeps an amount at the start of a line", () => {
    expect(recipeLines("1 egg\n2 cups of flour\n450g butter\n1/2 lemon")).toEqual([
      "1 egg",
      "2 cups of flour",
      "450g butter",
      "1/2 lemon",
    ]);
  });
});

describe("recipeExcerpt", () => {
  it("gives the first ingredients and the number of the others", () => {
    expect(recipeExcerpt(["flour", "salt"])).toBe("flour, salt");
    expect(recipeExcerpt(["flour", "salt", "soda", "buttermilk"], 12)).toBe(
      "flour, salt and 2 more",
    );
    expect(recipeExcerpt([])).toBe("");
  });
});

describe("recipeFieldsSchema", () => {
  const fields = {
    title: " Brown bread ",
    personId: null,
    note: "",
    serves: "One loaf",
    ingredients: ["450 g flour"],
    steps: ["Mix.", "Bake."],
  };

  it("accepts a recipe and cuts the spaces", () => {
    expect(recipeFieldsSchema.parse(fields).title).toBe("Brown bread");
  });

  it("needs a name, an ingredient and a step", () => {
    expect(recipeFieldsSchema.safeParse({ ...fields, title: " " }).success).toBe(false);
    expect(recipeFieldsSchema.safeParse({ ...fields, ingredients: [] }).success).toBe(false);
    expect(recipeFieldsSchema.safeParse({ ...fields, steps: [] }).success).toBe(false);
  });
});
