import type { PublicFamily } from "@app/shared";
import { useQueryClient } from "@tanstack/react-query";
import { TRPCClientError } from "@trpc/client";
import { api, client } from "../../api.ts";
import { LoginPage } from "./LoginPage.tsx";

/**
 * Changes an error from the server into a short message for the relative.
 * The messages are short because the page has one line for them.
 */
function toProblem(error: unknown): Error {
  if (error instanceof TRPCClientError) {
    const code = (error.data as { code?: string } | null | undefined)?.code;
    if (code === "TOO_MANY_REQUESTS") {
      return new Error("Too many tries. Try again in 15 minutes.");
    }
    if (code === "UNAUTHORIZED") {
      return new Error("That email or password is not correct.");
    }
    if (code === "BAD_REQUEST") {
      return new Error("Type your email address.");
    }
  }
  return new Error("We could not reach the site. Try again.");
}

/** The login page, connected to the server. */
export function LoginScreen({ family, notice }: { family: PublicFamily; notice?: string }) {
  const queryClient = useQueryClient();
  return (
    <LoginPage
      familyName={family.name ?? ""}
      crestUrl={family.crestUrl}
      notice={notice}
      onRequestLink={async (email) => {
        await client.auth.requestLink.mutate({ email }).catch((error) => {
          throw toProblem(error);
        });
      }}
      onPassword={async (email, password) => {
        await client.auth.usePassword.mutate({ email, password }).catch((error) => {
          throw toProblem(error);
        });
        await queryClient.invalidateQueries({ queryKey: api.auth.me.queryKey() });
      }}
    />
  );
}
