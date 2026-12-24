/**
 * A family recipe: whose it is, what goes in it and how to make it.
 * A member types the ingredients and the steps as plain lines, one on each line.
 */
import { z } from "zod";

/** A recipe has this number of ingredients and of steps at most. */
export const MAX_RECIPE_LINES = 80;

const line = (most: number, tooLong: string) => z.string().trim().min(1).max(most, tooLong);

/** What a member writes for a recipe. */
export const recipeFieldsSchema = z.object({
  title: z.string().trim().min(1, "Give the recipe a name.").max(160),
  /** The person on the tree whose recipe it is. Null when it is the recipe of no one person. */
  personId: z.uuid().nullable(),
  /** Where the recipe comes from, and when the family makes it. */
  note: z.string().trim().max(2000, "The text about the recipe can have 2,000 characters at most."),
  /** How much the recipe makes, in the words of the member: "6 people", "One loaf". */
  serves: z.string().trim().max(60, "Use 60 characters at most to say how much the recipe makes."),
  ingredients: z
    .array(line(200, "An ingredient can have 200 characters at most."))
    .min(1, "Give one ingredient at least.")
    .max(MAX_RECIPE_LINES, `A recipe can have ${MAX_RECIPE_LINES} ingredients at most.`),
  steps: z
    .array(line(2000, "A step can have 2,000 characters at most."))
    .min(1, "Give one step at least.")
    .max(MAX_RECIPE_LINES, `A recipe can have ${MAX_RECIPE_LINES} steps at most.`),
});
export type RecipeFields = z.infer<typeof recipeFieldsSchema>;

/** The sign or the number that some people type at the start of a line of a list. */
const LIST_MARK = /^(?:[-–—•*·]+|\(?\d{1,2}[.):]|step\s+\d{1,2}[.:)]?)\s+/i;

/**
 * The lines of a text field as a list: one entry for each line that has text.
 * A sign or a number at the start of a line is not part of the entry, because the page counts the steps.
 */
export function recipeLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((one) => one.trim().replace(LIST_MARK, "").trim())
    .filter((one) => one !== "");
}

/** The start of the list of ingredients, as one line for a list of recipes. */
export function recipeExcerpt(ingredients: readonly string[], most = 110): string {
  let text = "";
  for (const [at, one] of ingredients.entries()) {
    const next = text === "" ? one : `${text}, ${one}`;
    if (next.length > most && text !== "") {
      return `${text} and ${ingredients.length - at} more`;
    }
    text = next;
  }
  return text;
}
