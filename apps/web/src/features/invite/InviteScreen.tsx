import type { PublicFamily } from "@app/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, client } from "../../api.ts";
import { toProblem } from "../../lib/problem.ts";
import { InvitePage } from "./InvitePage.tsx";

/** The invite page, connected to the server. */
export function InviteScreen({
  family,
  token,
  onGoToSignIn,
}: {
  family: PublicFamily;
  token: string;
  onGoToSignIn(): void;
}) {
  const queryClient = useQueryClient();
  const invite = useQuery({ ...api.invite.preview.queryOptions({ token }), retry: false });

  if (invite.isPending) {
    return null;
  }
  return (
    <InvitePage
      familyName={family.name ?? ""}
      crestUrl={family.crestUrl}
      invite={invite.data ?? null}
      onGoToSignIn={onGoToSignIn}
      onAccept={async (name) => {
        await client.invite.accept.mutate({ token, name }).catch((error) => {
          throw toProblem(error);
        });
        await queryClient.invalidateQueries({ queryKey: api.auth.me.queryKey() });
      }}
    />
  );
}
