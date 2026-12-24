import { DEFAULT_INKS } from "@app/shared";
import type { CSSProperties } from "react";
import crest from "../assets/plates/crest.png";
import { GuestAlbum, GuestDoor, GuestFrame, GuestMessage } from "../features/albums/GuestSite.tsx";
import { InvitePage } from "../features/invite/InvitePage.tsx";
import { LoginPreview } from "../features/login/LoginPreview.tsx";
import { Inside } from "../features/rings/Inside.tsx";
import { MessagePage } from "../features/rings/MessagePage.tsx";
import { SetupPage, type SetupStep } from "../features/setup/SetupPage.tsx";
import { FixedRoutes } from "../lib/route.tsx";
import { AppPreview } from "./AppPreview.tsx";
import { SAMPLE_ALBUMS } from "./sampleAlbums.ts";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Pages with sample data and no server. Only the development server shows them.
 *
 * - `/?preview=login`: see `LoginPreview`.
 * - `/?preview=invite`. `&state=old` shows an invite that does not work. `&by=` sets the name of the member who invites.
 * - `/?preview=setup`. `&step=account` or `&step=crest` opens that step. `&crest=done` shows the crest step after the upload.
 * - `/?preview=guest` shows a shared album to a guest. `&state=door` shows the password form,
 *   `&state=old` a link that does not work, and `&page=/shared/sample/photo/f-pier` one photo.
 * - `/?preview=message` shows the page for a site that is not set up.
 * - `/?preview=app`: see `AppPreview`.
 * - `&motion=off` shows each page with the rings fully grown.
 * - A name that starts with "fail" makes the request fail.
 */
export function Preview({ name }: { name: string }) {
  const query = new URLSearchParams(location.search);
  if (name === "login") {
    return <LoginPreview />;
  }
  if (name === "app") {
    return <AppPreview />;
  }
  const still = (query.get("motion") === "off" ? { "--grow-time": "0ms" } : {}) as CSSProperties;
  const family = query.get("name") ?? "The McKinney Family";

  if (name === "guest") {
    return <GuestPreview family={family} query={query} />;
  }
  if (name === "invite") {
    return (
      <div style={still}>
        <InvitePage
          familyName={family}
          crestUrl={query.get("crest") === "none" ? null : crest}
          invite={
            query.get("state") === "old"
              ? null
              : {
                  email: query.get("email") ?? "nora.mckinney@example.com",
                  invitedByName: query.get("by") ?? "Seán McKinney",
                }
          }
          onAccept={async (typed) => {
            await wait(700);
            throw new Error(
              typed.startsWith("fail")
                ? "This invite does not work any more. Ask your relative for a new invite."
                : "The preview has no server.",
            );
          }}
          onGoToSignIn={() => location.assign("/?preview=login")}
        />
      </div>
    );
  }

  if (name === "setup") {
    return (
      <div style={still}>
        <SetupPage
          initial={{
            step: (query.get("step") ?? "site") as SetupStep,
            familyName: query.get("name") ?? (query.get("step") === null ? "" : family),
            ...(query.get("crest") === "done" ? { crestUrl: crest } : {}),
          }}
          onComplete={async ({ name: typed }) => {
            await wait(700);
            if (typed.startsWith("fail")) {
              throw new Error("The setup link is not correct. Use the link from the server log.");
            }
          }}
          onCrest={async (picture) => {
            await wait(700);
            if (picture.size > 5 * 1024 * 1024) {
              throw new Error("This picture is too large. Use a picture of 5 MB or smaller.");
            }
            return URL.createObjectURL(picture);
          }}
          onDone={() => location.assign("/?preview=login")}
        />
      </div>
    );
  }

  return (
    <div style={still}>
      <MessagePage
        title="Fado"
        crestUrl={null}
        heading="This site is not set up"
        text="To set it up, open the setup link from the server log."
        below={query.get("below") === "inside" ? <Inside /> : undefined}
      />
    </div>
  );
}

/** The pages of a guest who has the link of a shared album. */
function GuestPreview({ family, query }: { family: string; query: URLSearchParams }) {
  const state = query.get("state") ?? "open";
  const path = query.get("page") ?? "/shared/sample";
  const album = SAMPLE_ALBUMS[0];
  function hrefFor(to: string) {
    const next = new URLSearchParams(query);
    next.set("page", to);
    return `/?${next}`;
  }
  return (
    <FixedRoutes path={path} hrefFor={hrefFor}>
      <GuestFrame
        familyName={family}
        crestUrl={query.get("crest") === "none" ? null : crest}
        inks={query.get("crest") === "none" ? DEFAULT_INKS : { deep: "#016120", bright: "#edc502" }}
        title={state === "open" && album !== undefined ? album.name : "Photos"}
      >
        {state === "old" || album === undefined ? (
          <GuestMessage
            title="This link does not work"
            text="This link does not work. Ask the person who sent it for a new link."
          />
        ) : state === "door" ? (
          <GuestDoor
            familyName={family}
            onOpen={async (password) => {
              await wait(700);
              if (password.startsWith("fail")) {
                throw new Error(
                  "This password is not correct. Check it with the person who sent the link.",
                );
              }
              location.assign("/?preview=guest");
            }}
          />
        ) : (
          <GuestAlbum token="sample" path={path} album={album} />
        )}
      </GuestFrame>
    </FixedRoutes>
  );
}
