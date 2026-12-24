import { and, eq, gt, isNotNull, isNull } from "drizzle-orm";
import type { Database } from "../../db/client.ts";
import { album, guestSession } from "../../db/schema.ts";
import { hashToken, newToken } from "../../security/tokens.ts";

export const GUEST_COOKIE = "guest";
const GUEST_DAYS = 30;

/** True when the token of a guest opens this album, and the album is still shared. */
export async function guestCanSee(db: Database, token: string | null, albumId: string) {
  if (token === null) {
    return false;
  }
  const [row] = await db
    .select({ id: guestSession.id })
    .from(guestSession)
    .innerJoin(album, eq(guestSession.albumId, album.id))
    .where(
      and(
        eq(guestSession.tokenHash, hashToken(token)),
        eq(guestSession.albumId, albumId),
        gt(guestSession.expiresAt, new Date()),
        isNotNull(album.shareToken),
        isNull(album.removedAt),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Lets a guest see an album after the correct password.
 * A guest who already has a token keeps it, so one browser can open more than one album.
 */
export async function openForGuest(db: Database, currentToken: string | null, albumId: string) {
  const token = currentToken ?? newToken().token;
  const expiresAt = new Date(Date.now() + GUEST_DAYS * 24 * 60 * 60 * 1000);
  await db
    .insert(guestSession)
    .values({ albumId, tokenHash: hashToken(token), expiresAt })
    .onConflictDoUpdate({
      target: [guestSession.tokenHash, guestSession.albumId],
      set: { expiresAt },
    });
  return { token, expiresAt };
}

/** Closes the album for each guest who opened it. */
export const closeForGuests = (db: Pick<Database, "delete">, albumId: string) =>
  db.delete(guestSession).where(eq(guestSession.albumId, albumId));
