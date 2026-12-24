import { PRODUCT_NAME } from "@app/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { api, client } from "./api.ts";
import { GuestSite, sharedTokenOf } from "./features/albums/GuestSite.tsx";
import { InviteScreen } from "./features/invite/InviteScreen.tsx";
import { LoginScreen } from "./features/login/LoginScreen.tsx";
import { MessagePage } from "./features/rings/MessagePage.tsx";
import { SetupScreen } from "./features/setup/SetupScreen.tsx";
import { SignedIn } from "./features/shell/SignedIn.tsx";

// The production build does not include the previews or their sample crest.
const Preview = import.meta.env.DEV
  ? lazy(() => import("./preview/Preview.tsx").then((module) => ({ default: module.Preview })))
  : null;

const ENTRY_PATHS = { "/sign-in": "sign-in", "/invite": "invite", "/setup": "setup" } as const;

/** A link from an email or from the server log, with its secret token. */
type Entry = { kind: (typeof ENTRY_PATHS)[keyof typeof ENTRY_PATHS]; token: string };

/** Removes the token from the address bar and from the history. */
const clearAddress = () => history.replaceState(null, "", "/");

const WANTED_KEY = "wanted-page";
const WANTED_MINUTES = 60;

/**
 * Notes the page that a visitor wanted when the site asked them to sign in.
 * A link from an email, for example to an event, then opens after the sign-in,
 * also when the sign-in link opens in a different tab.
 */
function keepWantedPage() {
  const path = location.pathname;
  try {
    if (path === "/" || path in ENTRY_PATHS) {
      return;
    }
    localStorage.setItem(WANTED_KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // The site works with no memory of the page.
  }
}

/** Gives the page that the visitor wanted, one time. Null when the browser has none. */
function takeWantedPage(): string | null {
  try {
    const kept = JSON.parse(localStorage.getItem(WANTED_KEY) ?? "null") as {
      path?: unknown;
      at?: unknown;
    } | null;
    localStorage.removeItem(WANTED_KEY);
    const isFresh =
      typeof kept?.at === "number" && Date.now() - kept.at < WANTED_MINUTES * 60 * 1000;
    // Only a path of this site, never a different site.
    return isFresh && typeof kept?.path === "string" && /^\/[^/\\]/.test(kept.path)
      ? kept.path
      : null;
  } catch {
    return null;
  }
}

/** The token of a link. It is after the "#", so the browser does not send it to a server. */
function takeEntry(): Entry | null {
  const kind = ENTRY_PATHS[location.pathname as keyof typeof ENTRY_PATHS];
  if (kind === undefined) {
    return null;
  }
  const token = new URLSearchParams(location.hash.slice(1)).get("token") ?? "";
  // A login link works one time, so its token goes from the address immediately.
  // An invite or a setup link stays, so that the page still works after a reload.
  if (kind === "sign-in" || token === "") {
    clearAddress();
  }
  return token === "" ? null : { kind, token };
}

export function App() {
  // A preview has no server, so it must not start the queries of the site.
  const preview = new URLSearchParams(location.search).get("preview");
  if (Preview !== null && preview !== null) {
    return (
      <Suspense>
        <Preview name={preview} />
      </Suspense>
    );
  }
  // The link of a guest opens one shared album, and nothing more of the site.
  const sharedToken = sharedTokenOf(location.pathname);
  if (sharedToken !== null) {
    return <GuestSite token={sharedToken} />;
  }
  return <Site />;
}

function Site() {
  const queryClient = useQueryClient();
  const [entry, setEntry] = useState(takeEntry);
  const [linkState, setLinkState] = useState<"none" | "checking" | "failed">(
    entry?.kind === "sign-in" ? "checking" : "none",
  );
  // True from the moment the setup page opens. The setup page then stays open until
  // the person completes each step, also when the queries see the new family.
  const inSetup = useRef(false);
  const family = useQuery(api.family.public.queryOptions());
  const me = useQuery(api.auth.me.queryOptions());
  const linkToken = entry?.kind === "sign-in" ? entry.token : null;

  useEffect(() => {
    if (linkToken === null) {
      return;
    }
    let current = true;
    client.auth.useLink
      .mutate({ token: linkToken })
      .then(() => {
        const wanted = takeWantedPage();
        if (wanted !== null) {
          history.replaceState(null, "", wanted);
        }
        return queryClient.invalidateQueries({ queryKey: api.auth.me.queryKey() });
      })
      .then(() => current && setLinkState("none"))
      .catch(() => current && setLinkState("failed"));
    return () => {
      current = false;
    };
  }, [linkToken, queryClient]);

  // The private answers of a member do not stay in the page after the member signs out.
  const isOut = me.data === null;
  useEffect(() => {
    if (isOut) {
      queryClient.removeQueries({ type: "inactive" });
    }
  }, [isOut, queryClient]);

  const settled = !(family.isPending || me.isPending || linkState === "checking");
  const failed = family.isError || me.isError;
  const isSetUp = family.data?.isSetUp === true && family.data.name !== null;
  const view = !settled
    ? "loading"
    : failed
      ? "error"
      : entry?.kind === "setup" && (inSetup.current || !isSetUp)
        ? "setup"
        : !isSetUp
          ? "notSetUp"
          : me.data !== null && me.data !== undefined
            ? "home"
            : entry?.kind === "invite"
              ? "invite"
              : "login";

  // The sign-in page is open: note the page that the visitor wanted.
  // A member who is in does not need the note any more.
  useEffect(() => {
    if (view === "login") {
      keepWantedPage();
    } else if (view === "home") {
      try {
        localStorage.removeItem(WANTED_KEY);
      } catch {
        // No note was there.
      }
    }
  }, [view]);

  // The token of an invite or of the setup must not stay in the address after its page closes.
  const entryIsOver =
    entry !== null && entry.kind !== "sign-in" && (view === "home" || view === "login");
  useEffect(() => {
    if (entryIsOver) {
      clearAddress();
      setEntry(null);
    }
  }, [entryIsOver]);

  function leaveEntry() {
    inSetup.current = false;
    clearAddress();
    setEntry(null);
  }

  if (view === "loading") {
    return null;
  }
  if (view === "error" || family.data === undefined) {
    return (
      <MessagePage
        title={PRODUCT_NAME}
        crestUrl={null}
        heading="We could not reach the site"
        text="Check your connection, then try again."
        action={{
          label: "Try again",
          onClick: () => {
            void family.refetch();
            void me.refetch();
          },
        }}
      />
    );
  }
  if (view === "setup" && entry !== null) {
    inSetup.current = true;
    return (
      <SetupScreen
        token={entry.token}
        onDone={async () => {
          await queryClient.invalidateQueries();
          leaveEntry();
        }}
      />
    );
  }
  if (view === "notSetUp") {
    return (
      <MessagePage
        title={PRODUCT_NAME}
        crestUrl={null}
        heading="This site is not set up"
        text="To set it up, open the setup link from the server log."
      />
    );
  }
  if (view === "invite" && entry !== null) {
    return <InviteScreen family={family.data} token={entry.token} onGoToSignIn={leaveEntry} />;
  }
  if (view === "login" || me.data === null || me.data === undefined) {
    return (
      <LoginScreen
        family={family.data}
        {...(linkState === "failed" ? { notice: "This link is too old. Ask for a new one." } : {})}
      />
    );
  }

  return (
    <SignedIn
      family={{ ...family.data, name: family.data.name ?? PRODUCT_NAME }}
      account={me.data}
    />
  );
}
