import { TRPCClientError } from "@trpc/client";

/** The codes for which the server writes its message for a relative to read. */
const READABLE = new Set(["NOT_FOUND", "CONFLICT", "FORBIDDEN", "TOO_MANY_REQUESTS"]);

export const NO_ANSWER = "We could not reach the site. Try again.";

/** Changes an error from the server into an error with a short message for a relative. */
export function toProblem(error: unknown): Error {
  if (error instanceof TRPCClientError) {
    const code = (error.data as { code?: string } | null | undefined)?.code;
    if (code !== undefined && READABLE.has(code)) {
      return new Error(error.message);
    }
    if (code === "BAD_REQUEST") {
      return new Error("Check what you typed, then try again.");
    }
  }
  return new Error(NO_ANSWER);
}

/** The message of an error, or a general message when the error has none. */
export const messageOf = (error: unknown) =>
  error instanceof Error && error.message !== ""
    ? error.message
    : "Something went wrong. Try again.";
