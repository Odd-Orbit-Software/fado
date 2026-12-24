import { useSyncExternalStore } from "react";

/** The event that a browser gives when it can put the site on the device. */
type InstallEvent = Event & {
  prompt(): Promise<unknown>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

/** What the site knows about its place on the device. */
export type Install = {
  /** True when the site opened from the home screen, as an app. */
  isInstalled: boolean;
  /** True when the browser can ask the member now. Safari and Firefox cannot. */
  canAsk: boolean;
  /** Asks the member to put the site on the device. Gives true when the member agrees. */
  ask(): Promise<boolean>;
};

let waiting: InstallEvent | null = null;
let wasInstalled = false;
const listeners = new Set<() => void>();
const tell = () => {
  for (const listener of listeners) {
    listener();
  }
};

// The browser gives the event one time, soon after the page loads. The site keeps it.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    waiting = event as InstallEvent;
    tell();
  });
  window.addEventListener("appinstalled", () => {
    waiting = null;
    wasInstalled = true;
    tell();
  });
}

const isStandalone = () =>
  typeof window !== "undefined" &&
  (window.matchMedia("(display-mode: standalone)").matches ||
    // Safari on an iPhone has its own sign.
    (navigator as { standalone?: boolean }).standalone === true);

async function ask() {
  const event = waiting;
  if (event === null) {
    return false;
  }
  await event.prompt();
  const { outcome } = await event.userChoice;
  // A browser lets the site use the event one time.
  waiting = null;
  tell();
  return outcome === "accepted";
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Tells a page if the site is on the device, and lets the page ask the member. */
export function useInstall(): Install {
  const state = useSyncExternalStore(
    subscribe,
    () => `${waiting !== null}|${wasInstalled || isStandalone()}`,
  );
  const [canAsk, isInstalled] = state.split("|").map((part) => part === "true");
  return { canAsk: canAsk === true, isInstalled: isInstalled === true, ask };
}
