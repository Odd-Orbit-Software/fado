import { initTRPC, TRPCError } from "@trpc/server";
import type { Config } from "../config.ts";
import type { Database } from "../db/client.ts";
import type { account } from "../db/schema.ts";
import type { Mailer } from "../mail/mailer.ts";
import type { RateLimiter } from "../security/rate-limit.ts";

export type AccountRow = typeof account.$inferSelect;

/** The parts of the server that stay the same for each request. */
export type Services = {
  config: Config;
  db: Database;
  mailer: Mailer;
  /**
   * Does work after the server answered the member, for example an email to each relative.
   * A problem in that work goes to the server log. The member does not wait for it.
   */
  later(work: () => Promise<void>): void;
  limits: {
    /** Requests for a login link, for each client address. */
    loginLinkByClient: RateLimiter;
    /** Password attempts, for each client address. */
    passwordByClient: RateLimiter;
    /** Password attempts of a guest for one shared album, for each client address. */
    sharePasswordByClient: RateLimiter;
    /** Emails that ask a member for a story, for each account. */
    askByAccount: RateLimiter;
  };
  /**
   * The secret that lets the first person make the first admin account.
   * The server writes it to its log when it starts with no accounts.
   */
  setupToken: string | null;
};

export type Context = Services & {
  /** The account of the member who made the request, or null. */
  account: AccountRow | null;
  /** The token in the session cookie, or null. */
  sessionToken: string | null;
  /** The token in the cookie of a guest who opened a shared album, or null. */
  guestToken: string | null;
  clientAddress: string;
  setSessionCookie(token: string, expiresAt: Date): void;
  setGuestCookie(token: string, expiresAt: Date): void;
  clearSessionCookie(): void;
};

const t = initTRPC.context<Context>().create({
  // An error that goes to the browser never includes a stack trace. The server log has it.
  isDev: false,
});

export const router = t.router;

/** A procedure that a person with no account can call. */
export const publicProcedure = t.procedure;

/** A procedure that only a logged-in member can call. */
export const memberProcedure = t.procedure.use(({ ctx, next }) => {
  if (ctx.account === null) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Sign in first." });
  }
  return next({ ctx: { ...ctx, account: ctx.account } });
});

/** A procedure that only an admin can call. */
export const adminProcedure = memberProcedure.use(({ ctx, next }) => {
  if (ctx.account.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Only an admin can do this." });
  }
  return next();
});
