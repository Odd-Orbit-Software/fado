import { client } from "../../api.ts";
import { NO_ANSWER, toProblem } from "../../lib/problem.ts";
import { SetupPage } from "./SetupPage.tsx";

/** Sends the picture of the crest to the server and gives the address of the saved crest. */
export async function saveCrest(picture: File): Promise<string> {
  // The server finds the type of the picture from its contents, not from this header.
  const response = await fetch("/api/media/crest", {
    method: "PUT",
    headers: { "content-type": "application/octet-stream" },
    body: picture,
  }).catch(() => {
    throw new Error(NO_ANSWER);
  });
  if (response.status === 413) {
    throw new Error("This picture is too large. Use a picture of 5 MB or smaller.");
  }
  if (response.status === 415) {
    throw new Error("Use a PNG, JPEG or WebP picture.");
  }
  const answer = (await response.json().catch(() => null)) as {
    crestUrl?: string;
    error?: string;
  } | null;
  if (!response.ok || typeof answer?.crestUrl !== "string") {
    throw new Error(answer?.error ?? NO_ANSWER);
  }
  return answer.crestUrl;
}

/** The setup page, connected to the server. `token` is the setup token from the server log. */
export function SetupScreen({ token, onDone }: { token: string; onDone(): void }) {
  return (
    <SetupPage
      onComplete={async (values) => {
        await client.setup.complete.mutate({ setupToken: token, ...values }).catch((error) => {
          throw toProblem(error);
        });
      }}
      onCrest={saveCrest}
      onDone={onDone}
    />
  );
}
