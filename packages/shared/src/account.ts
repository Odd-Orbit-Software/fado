import { z } from "zod";

/** An email address. The schema removes outer spaces and makes the letters lower case. */
export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));

/** The name of a person or of a family, as a member types it. */
export const displayNameSchema = z.string().trim().min(1).max(100);

export const passwordSchema = z.string().min(10).max(200);

export const accountRoleSchema = z.enum(["admin", "member"]);
export type AccountRole = z.infer<typeof accountRoleSchema>;

/** The facts about an account that the account's owner can see. */
export const accountSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string(),
  role: accountRoleSchema,
  hasPassword: z.boolean(),
  /** True when the member wants the emails about family events. */
  eventMail: z.boolean(),
  /** False when the member does not want the weekly email about what is new. */
  digestMail: z.boolean(),
  /** The contact details that the member gives to the family. Empty for none. */
  phone: z.string(),
  address: z.string(),
  /** True when the other members can see the email address of the member. */
  showEmail: z.boolean(),
  /** True for a member who did not take the tour of the site and did not stop it. */
  needsTour: z.boolean(),
});
export type Account = z.infer<typeof accountSchema>;

/** A link that Fado sent by email stays valid for this number of minutes. */
export const LOGIN_LINK_MINUTES = 20;

/** An invite stays valid for this number of days. */
export const INVITE_DAYS = 14;

/** The contact details that a member gives to the family. Each part can be empty. */
export const contactSchema = z.object({
  phone: z
    .string()
    .trim()
    .max(40)
    .regex(/^[\d\s()+./-]*$/, "A phone number has only figures, spaces and the signs + ( ) - . /"),
  /** The address, in a few lines. */
  address: z
    .string()
    .max(400)
    .transform((text) =>
      text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line !== "")
        .join("\n"),
    ),
  showEmail: z.boolean(),
});
export type Contact = z.infer<typeof contactSchema>;
