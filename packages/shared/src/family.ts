import { z } from "zod";
import { inksSchema } from "./inks.ts";

/** The facts about the family that the login page shows to everyone. */
export const publicFamilySchema = z.object({
  /** False until the first admin completes the setup sequence. */
  isSetUp: z.boolean(),
  name: z.string().nullable(),
  crestUrl: z.string().nullable(),
  /** The two colours of the site, which come from the crest. */
  inks: inksSchema,
});

export type PublicFamily = z.infer<typeof publicFamilySchema>;

/** Words that are in the name of most family sites. They give no initial. */
const NOT_A_NAME = new Set(["the", "family", "families", "and", "of", "clan", "house"]);

/**
 * The initials of a family, for a family that has no crest: 3 letters at most.
 * "The Kelly-Byrne Family" gives "KB".
 */
export function familyInitials(familyName: string) {
  const words = familyName.split(/[\s\-\u2010-\u2015&]+/).filter((word) => /^\p{L}/u.test(word));
  const names = words.filter((word) => !NOT_A_NAME.has(word.toLocaleLowerCase()));
  return (names.length > 0 ? names : words)
    .slice(0, 3)
    .map((word) => (Array.from(word)[0] ?? "").toLocaleUpperCase())
    .join("");
}
