import { argon2, randomBytes, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const argon2Async = promisify(argon2);

// The OWASP minimum for Argon2id: 19 MiB of memory, 2 passes, 1 thread.
const PARAMETERS = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 };

/** Makes a hash of the form `argon2id$memory$passes$parallelism$salt$hash`. */
export async function hashPassword(password: string) {
  const nonce = randomBytes(16);
  const hash = await argon2Async("argon2id", { message: password, nonce, ...PARAMETERS });
  const { memory, passes, parallelism } = PARAMETERS;
  return [
    "argon2id",
    memory,
    passes,
    parallelism,
    nonce.toString("base64url"),
    Buffer.from(hash).toString("base64url"),
  ].join("$");
}

export async function passwordMatches(password: string, stored: string) {
  const [algorithm, memory, passes, parallelism, salt, expected] = stored.split("$");
  if (algorithm !== "argon2id" || salt === undefined || expected === undefined) {
    return false;
  }
  const expectedHash = Buffer.from(expected, "base64url");
  const hash = await argon2Async("argon2id", {
    message: password,
    nonce: Buffer.from(salt, "base64url"),
    memory: Number(memory),
    passes: Number(passes),
    parallelism: Number(parallelism),
    tagLength: expectedHash.length,
  });
  return timingSafeEqual(Buffer.from(hash), expectedHash);
}
