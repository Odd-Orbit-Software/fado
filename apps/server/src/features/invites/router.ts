import { accountSchema, displayNameSchema, emailSchema, INVITE_DAYS } from "@app/shared";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { account, invite } from "../../db/schema.ts";
import { inviteMail } from "../../mail/templates.ts";
import { hashToken, newToken } from "../../security/tokens.ts";
import { memberProcedure, publicProcedure, router } from "../../trpc/trpc.ts";
import { createSession, toAccount } from "../auth/sessions.ts";
import { getSiteName } from "../family/site.ts";

const tokenInput = z.object({ token: z.string().min(1).max(200) });

const INVITE_NOT_VALID = new TRPCError({
  code: "NOT_FOUND",
  message: "This invite does not work any more. Ask your relative for a new invite.",
});

/** An invite that a person can still accept. */
const isOpen = () => and(isNull(invite.acceptedAt), gt(invite.expiresAt, new Date()));

export const inviteRouter = router({
  /** Invites a relative by email. A new invite replaces an open invite to the same address. */
  create: memberProcedure
    .input(z.object({ email: emailSchema }))
    .mutation(async ({ ctx, input }) => {
      const [member] = await ctx.db
        .select({ id: account.id })
        .from(account)
        .where(eq(account.email, input.email));
      if (member !== undefined) {
        throw new TRPCError({ code: "CONFLICT", message: "This person is already a member." });
      }

      const { token, tokenHash } = newToken();
      const expiresAt = new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000);
      const created = await ctx.db.transaction(async (tx) => {
        await tx
          .delete(invite)
          .where(and(eq(invite.email, input.email), isNull(invite.acceptedAt)));
        const [row] = await tx
          .insert(invite)
          .values({ email: input.email, invitedBy: ctx.account.id, tokenHash, expiresAt })
          .returning({ id: invite.id });
        return row;
      });

      await ctx.mailer.send(
        inviteMail({
          to: input.email,
          siteName: await getSiteName(ctx.db),
          inviterName: ctx.account.name,
          url: `${ctx.config.publicUrl}/invite#token=${token}`,
        }),
      );
      return { id: created?.id ?? null };
    }),

  /** The invites that nobody accepted yet. */
  listOpen: memberProcedure.query(async ({ ctx }) => {
    const rows = await ctx.db
      .select({
        id: invite.id,
        email: invite.email,
        invitedBy: invite.invitedBy,
        invitedByName: account.name,
        createdAt: invite.createdAt,
        expiresAt: invite.expiresAt,
      })
      .from(invite)
      .innerJoin(account, eq(invite.invitedBy, account.id))
      .where(isOpen())
      .orderBy(desc(invite.createdAt));
    return rows.map(({ invitedBy, ...row }) => ({
      ...row,
      /** The same rule as `cancel`, so the page shows the button only when it works. */
      canCancel: ctx.account.role === "admin" || invitedBy === ctx.account.id,
    }));
  }),

  /** Cancels an open invite. A member can cancel their own invites. An admin can cancel all invites. */
  cancel: memberProcedure.input(z.object({ id: z.uuid() })).mutation(async ({ ctx, input }) => {
    const mine = ctx.account.role === "admin" ? undefined : eq(invite.invitedBy, ctx.account.id);
    const removed = await ctx.db
      .delete(invite)
      .where(and(eq(invite.id, input.id), isNull(invite.acceptedAt), mine))
      .returning({ id: invite.id });
    if (removed.length === 0) {
      throw new TRPCError({ code: "NOT_FOUND", message: "This invite does not exist." });
    }
    return { done: true };
  }),

  /** What the invite page shows before the relative accepts. */
  preview: publicProcedure.input(tokenInput).query(async ({ ctx, input }) => {
    const [row] = await ctx.db
      .select({ email: invite.email, invitedByName: account.name })
      .from(invite)
      .innerJoin(account, eq(invite.invitedBy, account.id))
      .where(and(eq(invite.tokenHash, hashToken(input.token)), isOpen()));
    if (row === undefined) {
      throw INVITE_NOT_VALID;
    }
    return row;
  }),

  /** Makes the account of the invited relative and logs them in. */
  accept: publicProcedure
    .input(tokenInput.extend({ name: displayNameSchema }))
    .output(accountSchema)
    .mutation(async ({ ctx, input }) => {
      const member = await ctx.db.transaction(async (tx) => {
        // One statement marks the invite as accepted, so two requests cannot both use it.
        const [accepted] = await tx
          .update(invite)
          .set({ acceptedAt: new Date() })
          .where(and(eq(invite.tokenHash, hashToken(input.token)), isOpen()))
          .returning({ email: invite.email });
        if (accepted === undefined) {
          throw INVITE_NOT_VALID;
        }
        const [created] = await tx
          .insert(account)
          .values({ email: accepted.email, name: input.name, role: "member" })
          .onConflictDoNothing()
          .returning();
        if (created === undefined) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "An account with this email address already exists. Sign in instead.",
          });
        }
        return created;
      });
      const created = await createSession(ctx.db, member.id);
      ctx.setSessionCookie(created.token, created.expiresAt);
      return toAccount(member);
    }),
});
