import {
  accountRoleSchema,
  DEFAULT_INKS,
  displayNameSchema,
  emailSchema,
  type PublicFamily,
  publicFamilySchema,
} from "@app/shared";
import { TRPCError } from "@trpc/server";
import { and, asc, count, eq, isNull, ne } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../../db/client.ts";
import { account, family, loginLink } from "../../db/schema.ts";
import { adminProcedure, memberProcedure, publicProcedure, router } from "../../trpc/trpc.ts";
import { crestInks } from "../media/crest-inks.ts";
import { crestUrlFor } from "../media/crest-url.ts";

async function getMember(db: Pick<Database, "select">, id: string) {
  const [row] = await db.select().from(account).where(eq(account.id, id));
  if (row === undefined) {
    throw new TRPCError({ code: "NOT_FOUND", message: "This member is not on the site." });
  }
  return row;
}

export const familyRouter = router({
  /** The facts that the login page shows before a member logs in. */
  public: publicProcedure
    .output(publicFamilySchema)
    .query(async ({ ctx }): Promise<PublicFamily> => {
      const [row] = await ctx.db.select().from(family).limit(1);
      if (row === undefined) {
        return { isSetUp: false, name: null, crestUrl: null, inks: DEFAULT_INKS };
      }
      return {
        isSetUp: row.setupCompletedAt !== null,
        name: row.name,
        crestUrl: crestUrlFor(row.crestPath),
        inks: await crestInks(ctx.config.mediaDir, row.crestPath),
      };
    }),

  /**
   * The members of the site. A member sees names and roles. Only an admin also gets
   * the email addresses, to help a member who cannot sign in.
   */
  members: memberProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: account.id,
        name: account.name,
        role: account.role,
        email: account.email,
        joinedAt: account.createdAt,
        phone: account.phone,
        address: account.address,
        showEmail: account.showEmail,
      })
      .from(account)
      .orderBy(asc(account.name), asc(account.id));
    const isAdmin = ctx.account.role === "admin";
    // A member sees an email address only when its owner shows it. An admin sees each one.
    return rows.map(({ email, joinedAt, showEmail, ...row }) => ({
      ...row,
      ...(isAdmin || showEmail || row.id === ctx.account.id ? { email } : {}),
      ...(isAdmin ? { joinedAt } : {}),
    }));
  }),

  /** Makes a member an admin, or an admin a member. The site always keeps one admin. */
  setRole: adminProcedure
    .input(z.object({ accountId: z.uuid(), role: accountRoleSchema }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const member = await getMember(tx, input.accountId);
        if (member.role === "admin" && input.role === "member") {
          const [others] = await tx
            .select({ total: count() })
            .from(account)
            .where(and(eq(account.role, "admin"), ne(account.id, member.id)));
          if ((others?.total ?? 0) === 0) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "The site needs one admin. Make a different member an admin first.",
            });
          }
        }
        await tx.update(account).set({ role: input.role }).where(eq(account.id, member.id));
        return { done: true };
      }),
    ),

  /**
   * Changes the email address of a member, for a member who cannot use the old address.
   * The links that the site sent to the old address stop.
   */
  setEmail: adminProcedure
    .input(z.object({ accountId: z.uuid(), email: emailSchema }))
    .mutation(async ({ ctx, input }) => {
      const member = await getMember(ctx.db, input.accountId);
      if (member.email === input.email) {
        return { done: true };
      }
      const [taken] = await ctx.db
        .select({ id: account.id })
        .from(account)
        .where(eq(account.email, input.email));
      if (taken !== undefined) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "A different member uses this email address.",
        });
      }
      await ctx.db.transaction(async (tx) => {
        await tx.update(account).set({ email: input.email }).where(eq(account.id, member.id));
        await tx
          .delete(loginLink)
          .where(and(eq(loginLink.accountId, member.id), isNull(loginLink.usedAt)));
      });
      return { done: true };
    }),

  /**
   * Removes the account of a member. The photos, the stories and the changes of the member stay,
   * with no name. The member can get a new invite later. An admin cannot remove their own account.
   */
  removeMember: adminProcedure
    .input(z.object({ accountId: z.uuid() }))
    .mutation(async ({ ctx, input }) => {
      if (input.accountId === ctx.account.id) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "You cannot remove your own account. Ask a different admin.",
        });
      }
      const member = await getMember(ctx.db, input.accountId);
      await ctx.db.delete(account).where(eq(account.id, member.id));
      return { done: true };
    }),

  /** Changes the name of the family. The login page and each email show this name. */
  setName: adminProcedure
    .input(z.object({ name: displayNameSchema }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.update(family).set({ name: input.name });
      return { name: input.name };
    }),
});
