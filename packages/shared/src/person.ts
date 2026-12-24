import { z } from "zod";

/**
 * A date that can be incomplete, because a family does not always know the day.
 * The forms are "1902", "1902-03" and "1902-03-14".
 */
export const partialDateSchema = z
  .string()
  .regex(
    /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/,
    "Use a year, a year and month, or a full date.",
  )
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    if (year === undefined || month === undefined || day === undefined) {
      return true;
    }
    // Day 0 of the next month is the last day of this month.
    return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
  }, "This date does not exist.");
export type PartialDate = z.infer<typeof partialDateSchema>;

/** The year of a partial date. */
export const yearOf = (date: PartialDate) => Number(date.slice(0, 4));

export const sexSchema = z.enum(["female", "male"]);

/**
 * A date in the life of a person that a member adds, for example "Moved to Dublin".
 * The tree gives the other dates itself: the births, the weddings and the deaths.
 */
export const milestoneFieldsSchema = z.object({
  date: partialDateSchema,
  text: z
    .string()
    .trim()
    .min(1, "Say what happened.")
    .max(200, "The text can have 200 characters at most."),
});
export type MilestoneFields = z.infer<typeof milestoneFieldsSchema>;

const shortText = z.string().trim().max(200);
/** Changes an empty answer to null, so the database does not hold empty text. */
const optionalText = shortText.nullable().transform((value) => (value === "" ? null : value));

/** The facts about a person that a member can type. */
export const personFieldsSchema = z.object({
  givenName: shortText.min(1, "Type a first name."),
  familyName: optionalText,
  /** The family name at birth, if it changed later. */
  birthFamilyName: optionalText,
  /** The name that the family uses, for example "Nana Kit". */
  knownAs: optionalText,
  sex: sexSchema.nullable(),
  birthDate: partialDateSchema.nullable(),
  birthPlace: optionalText,
  deathDate: partialDateSchema.nullable(),
  deathPlace: optionalText,
  /** False for a person who died, also when nobody knows the date. */
  isLiving: z.boolean(),
});
export type PersonFields = z.infer<typeof personFieldsSchema>;

export const parentKindSchema = z.enum(["birth", "adoptive", "step", "foster"]);
export type ParentKind = z.infer<typeof parentKindSchema>;

export const partnershipKindSchema = z.enum(["married", "partners"]);
export type PartnershipKind = z.infer<typeof partnershipKindSchema>;

/** How a new person joins a person who is already on the tree. */
export const relationToSchema = z.discriminatedUnion("as", [
  z.object({
    as: z.literal("child"),
    of: z.uuid(),
    kind: parentKindSchema.default("birth"),
    /** The second parent, when the member adds a child to a couple. */
    otherParent: z.uuid().optional(),
  }),
  z.object({ as: z.literal("parent"), of: z.uuid(), kind: parentKindSchema.default("birth") }),
  z.object({
    as: z.literal("partner"),
    of: z.uuid(),
    kind: partnershipKindSchema.default("married"),
  }),
]);
export type RelationTo = z.infer<typeof relationToSchema>;

/** The name that the site shows for a person. */
export function displayName(person: {
  givenName: string;
  familyName: string | null;
  knownAs: string | null;
}) {
  return person.knownAs ?? [person.givenName, person.familyName].filter(Boolean).join(" ");
}
