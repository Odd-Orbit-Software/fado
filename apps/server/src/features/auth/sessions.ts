import type { Account } from "@app/shared";
import { and, eq, gt } from "drizzle-orm";
import type { Database } from "../../db/client.ts";
import { account, session } from "../../db/schema.ts";
import { hashToken, newToken } from "../../security/tokens.ts";
import type { AccountRow } from "../../trpc/trpc.ts";

export const SESSION_COOKIE = "session";
const SESSION_DAYS = 60;

export async function createSession(db: Database, accountId: string) {
  const { token, tokenHash } = newToken();
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(session).values({ accountId, tokenHash, expiresAt });
  return { token, expiresAt };
}

export async function findAccountBySessionToken(db: Database, token: string) {
  const [row] = await db
    .select({ account })
    .from(session)
    .innerJoin(account, eq(session.accountId, account.id))
    .where(and(eq(session.tokenHash, hashToken(token)), gt(session.expiresAt, new Date())))
    .limit(1);
  return row?.account ?? null;
}

export async function deleteSession(db: Database, token: string) {
  await db.delete(session).where(eq(session.tokenHash, hashToken(token)));
}

/** Removes the fields that must stay on the server. */
export function toAccount(row: AccountRow): Account {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    hasPassword: row.passwordHash !== null,
    eventMail: row.eventMail,
    digestMail: row.digestMail,
    phone: row.phone,
    address: row.address,
    showEmail: row.showEmail,
    needsTour: row.tourDoneAt === null,
  };
}
