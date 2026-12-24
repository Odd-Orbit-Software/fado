import {
  accountSchema,
  contactSchema,
  displayNameSchema,
  emailSchema,
  LOGIN_LINK_MINUTES,
  passwordSchema,
} from "@app/shared";
import { TRPCError } from "@trpc/server";
import { and, count, eq, gt, isNull } from "drizzle-orm";
import { z } from "zod";
import { account, loginLink } from "../../db/schema.ts";
import { emailChangedMail, loginLinkMail, newEmailMail } from "../../mail/templates.ts";
import { hashPassword, passwordMatches } from "../../security/password.ts";
import { hashToken, newToken } from "../../security/tokens.ts";
import { memberProcedure, publicProcedure, router } from "../../trpc/trpc.ts";
import { getSiteName } from "../family/site.ts";
import { createSession, deleteSession, toAccount } from "./sessions.ts";

/** One account can get this number of links in the life of one link. */
const MAX_LINKS_PER_ACCOUNT = 5;

const TOO_MANY = new TRPCError({
  code: "TOO_MANY_REQUESTS",
  message: "Too many attempts. Wait 15 minutes, then try again.",
});

export const authRouter = router({
  /** The account of the member who is logged in, or null. */
  me: publicProcedure.output(accountSchema.nullable()).query(({ ctx }) => {
    return ctx.account === null ? null : toAccount(ctx.account);
  }),

  /**
   * Sends a login link to the address, if an account has that address.
   * The answer is the same when no account has it, so that a stranger
   * cannot learn who is a member.
   */
  requestLink: publicProcedure
    .input(z.object({ email: emailSchema }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.limits.loginLinkByClient.take(ctx.clientAddress)) {
        throw TOO_MANY;
      }
      const [member] = await ctx.db.select().from(account).where(eq(account.email, input.email));
      if (member === undefined) {
        return { sent: true };
      }
      const [recent] = await ctx.db
        .select({ total: count() })
        .from(loginLink)
        .where(and(eq(loginLink.accountId, member.id), gt(loginLink.expiresAt, new Date())));
      if ((recent?.total ?? 0) >= MAX_LINKS_PER_ACCOUNT) {
        return { sent: true };
      }

      const { token, tokenHash } = newToken();
      const expiresAt = new Date(Date.now() + LOGIN_LINK_MINUTES * 60 * 1000);
      await ctx.db.insert(loginLink).values({ accountId: member.id, tokenHash, expiresAt });
      // The token is after the "#", so browsers do not send it to a server and no log records it.
      const url = `${ctx.config.publicUrl}/sign-in#token=${token}`;
      await ctx.mailer.send(
        loginLinkMail({ to: member.email, siteName: await getSiteName(ctx.db), url }),
      );
      return { sent: true };
    }),

  /** Logs the member in with the token from a login link. A token works one time. */
  useLink: publicProcedure
    .input(z.object({ token: z.string().min(1).max(200) }))
    .output(accountSchema)
    .mutation(async ({ ctx, input }) => {
      // One statement marks the link as used, so two requests cannot both use it.
      const [link] = await ctx.db
        .update(loginLink)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(loginLink.tokenHash, hashToken(input.token)),
            isNull(loginLink.usedAt),
            gt(loginLink.expiresAt, new Date()),
          ),
        )
        .returning({ accountId: loginLink.accountId, newEmail: loginLink.newEmail });
      if (link === undefined) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "This link does not work any more. Ask for a new link.",
        });
      }
      let [member] = await ctx.db.select().from(account).where(eq(account.id, link.accountId));
      if (member === undefined) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This account does not exist." });
      }
      // A link to a new email address: the member showed that the address is theirs.
      if (link.newEmail !== null && link.newEmail !== member.email) {
        const oldEmail = member.email;
        const newEmail = link.newEmail;
        [member] = await ctx.db
          .update(account)
          .set({ email: newEmail })
          .where(eq(account.id, member.id))
          .returning()
          .catch(() => {
            throw new TRPCError({
              code: "CONFLICT",
              message: "A different member now uses this email address.",
            });
          });
        if (member === undefined) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "This account does not exist." });
        }
        const siteName = await getSiteName(ctx.db);
        ctx.later(() => ctx.mailer.send(emailChangedMail({ to: oldEmail, siteName, newEmail })));
      }
      const created = await createSession(ctx.db, member.id);
      ctx.setSessionCookie(created.token, created.expiresAt);
      return toAccount(member);
    }),

  usePassword: publicProcedure
    .input(z.object({ email: emailSchema, password: z.string().min(1).max(200) }))
    .output(accountSchema)
    .mutation(async ({ ctx, input }) => {
      if (!ctx.limits.passwordByClient.take(ctx.clientAddress)) {
        throw TOO_MANY;
      }
      const [member] = await ctx.db.select().from(account).where(eq(account.email, input.email));
      const stored = member?.passwordHash ?? null;
      if (
        member === undefined ||
        stored === null ||
        !(await passwordMatches(input.password, stored))
      ) {
        throw new TRPCError({
          code: "UNAUTHORIZED",
          message: "The email address or the password is not correct.",
        });
      }
      const created = await createSession(ctx.db, member.id);
      ctx.setSessionCookie(created.token, created.expiresAt);
      return toAccount(member);
    }),

  /**
   * Starts a change of the email address of the member. The site sends a link to the new address.
   * The address of the account changes when the member uses that link.
   */
  requestEmailChange: memberProcedure
    .input(z.object({ email: emailSchema }))
    .mutation(async ({ ctx, input }) => {
      if (input.email === ctx.account.email) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This is your address now." });
      }
      if (!ctx.limits.loginLinkByClient.take(ctx.clientAddress)) {
        throw TOO_MANY;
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
      const { token, tokenHash } = newToken();
      const expiresAt = new Date(Date.now() + LOGIN_LINK_MINUTES * 60 * 1000);
      await ctx.db
        .insert(loginLink)
        .values({ accountId: ctx.account.id, tokenHash, expiresAt, newEmail: input.email });
      const url = `${ctx.config.publicUrl}/sign-in#token=${token}`;
      await ctx.mailer.send(
        newEmailMail({ to: input.email, siteName: await getSiteName(ctx.db), url }),
      );
      return { sent: true };
    }),

  /** Sets or changes the password of the member who is logged in. */
  setPassword: memberProcedure
    .input(z.object({ password: passwordSchema }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .update(account)
        .set({ passwordHash: await hashPassword(input.password) })
        .where(eq(account.id, ctx.account.id));
      return { done: true };
    }),

  /** Changes the name of the member who is logged in. */
  setName: memberProcedure
    .input(z.object({ name: displayNameSchema }))
    .output(accountSchema)
    .mutation(async ({ ctx, input }) => {
      await ctx.db.update(account).set({ name: input.name }).where(eq(account.id, ctx.account.id));
      return toAccount({ ...ctx.account, name: input.name });
    }),

  /** Starts or stops the emails about family events for the member who is logged in. */
  setEventMail: memberProcedure
    .input(z.object({ on: z.boolean() }))
    .output(accountSchema)
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .update(account)
        .set({ eventMail: input.on })
        .where(eq(account.id, ctx.account.id));
      return toAccount({ ...ctx.account, eventMail: input.on });
    }),

  /** Starts or stops the weekly email about what is new, for the member who is logged in. */
  setDigestMail: memberProcedure
    .input(z.object({ on: z.boolean() }))
    .output(accountSchema)
    .mutation(async ({ ctx, input }) => {
      await ctx.db
        .update(account)
        .set({ digestMail: input.on })
        .where(eq(account.id, ctx.account.id));
      return toAccount({ ...ctx.account, digestMail: input.on });
    }),

  /** Keeps the contact details that the member gives to the family. */
  setContact: memberProcedure
    .input(contactSchema)
    .output(accountSchema)
    .mutation(async ({ ctx, input }) => {
      await ctx.db.update(account).set(input).where(eq(account.id, ctx.account.id));
      return toAccount({ ...ctx.account, ...input });
    }),

  /** Notes that the member finished or stopped the tour, so the site does not offer it again. */
  finishTour: memberProcedure.output(accountSchema).mutation(async ({ ctx }) => {
    const tourDoneAt = ctx.account.tourDoneAt ?? new Date();
    await ctx.db.update(account).set({ tourDoneAt }).where(eq(account.id, ctx.account.id));
    return toAccount({ ...ctx.account, tourDoneAt });
  }),

  logOut: publicProcedure.mutation(async ({ ctx }) => {
    if (ctx.sessionToken !== null) {
      await deleteSession(ctx.db, ctx.sessionToken);
    }
    ctx.clearSessionCookie();
    return { done: true };
  }),
});
