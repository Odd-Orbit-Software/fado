import { accountSchema, displayNameSchema, emailSchema } from "@app/shared";
import { TRPCError } from "@trpc/server";
import { count } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../../db/client.ts";
import { account, family } from "../../db/schema.ts";
import { secretsMatch } from "../../security/tokens.ts";
import { publicProcedure, router } from "../../trpc/trpc.ts";
import { createSession, toAccount } from "../auth/sessions.ts";

/** An install needs setup until it has its first account. */
export async function needsSetup(db: Pick<Database, "select">) {
  const [row] = await db.select({ total: count() }).from(account);
  return (row?.total ?? 0) === 0;
}

export const setupRouter = router({
  status: publicProcedure.query(async ({ ctx }) => {
    return { needsSetup: await needsSetup(ctx.db) };
  }),

  /**
   * Makes the family and the first admin account, and logs the admin in.
   * It works one time, and only with the setup token from the server log.
   */
  complete: publicProcedure
    .input(
      z.object({
        setupToken: z.string().min(1).max(200),
        familyName: displayNameSchema,
        name: displayNameSchema,
        email: emailSchema,
      }),
    )
    .output(accountSchema)
    .mutation(async ({ ctx, input }) => {
      if (ctx.setupToken === null || !secretsMatch(input.setupToken, ctx.setupToken)) {
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "The setup link is not correct. Use the link from the server log.",
        });
      }
      const admin = await ctx.db.transaction(async (tx) => {
        // The lock makes two setup requests run one after the other.
        await tx.execute("lock table account in exclusive mode");
        if (!(await needsSetup(tx))) {
          throw new TRPCError({ code: "FORBIDDEN", message: "This site is already set up." });
        }
        await tx
          .insert(family)
          .values({ name: input.familyName, setupCompletedAt: new Date() })
          .onConflictDoUpdate({
            target: family.id,
            set: { name: input.familyName, setupCompletedAt: new Date() },
          });
        const [created] = await tx
          .insert(account)
          .values({ email: input.email, name: input.name, role: "admin" })
          .returning();
        if (created === undefined) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        }
        return created;
      });
      const created = await createSession(ctx.db, admin.id);
      ctx.setSessionCookie(created.token, created.expiresAt);
      return toAccount(admin);
    }),
});
