import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Makes a secret token for a link or a cookie.
 * Send `token` to the member. Store only `tokenHash`.
 */
export function newToken() {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** Compares two secrets in a time that does not depend on where they differ. */
export function secretsMatch(a: string, b: string) {
  const left = createHash("sha256").update(a).digest();
  const right = createHash("sha256").update(b).digest();
  return timingSafeEqual(left, right);
}
