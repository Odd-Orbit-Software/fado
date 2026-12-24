import type { CSSProperties } from "react";
import crest from "../../assets/plates/crest.png";
import { LoginPage } from "./LoginPage.tsx";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The login page with the sample family from the approved comp and no server.
 * Only the development server shows it, at `/?preview=login`.
 *
 * - `&state=sent`, `&state=password` or `&state=problem` opens the page in that state.
 * - `&crest=none` shows a family with no crest.
 * - `&motion=off` shows the page with the rings fully grown.
 * - An address that starts with "fail" makes the request fail.
 */
export function LoginPreview() {
  const query = new URLSearchParams(location.search);
  const state = query.get("state");

  const respond = async (email: string) => {
    await wait(700);
    if (email.startsWith("fail")) {
      throw new Error("Too many tries. Try again in 15 minutes.");
    }
  };

  return (
    <div style={(query.get("motion") === "off" ? { "--grow-time": "0ms" } : {}) as CSSProperties}>
      <LoginPage
        familyName={query.get("name") ?? "The McKinney Family"}
        crestUrl={query.get("crest") === "none" ? null : crest}
        onRequestLink={respond}
        onPassword={async (email) => {
          await respond(email);
          throw new Error("That email or password is not correct.");
        }}
        notice={state === "problem" ? "This link is too old. Ask for a new one." : undefined}
        initial={
          state === "sent"
            ? { sentTo: "nora.mckinney@example.com" }
            : state === "password"
              ? { mode: "password" }
              : undefined
        }
      />
    </div>
  );
}
