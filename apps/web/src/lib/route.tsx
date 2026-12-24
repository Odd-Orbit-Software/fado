import {
  type AnchorHTMLAttributes,
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
  useMemo,
  useSyncExternalStore,
} from "react";

/** How the pages of the site find their address and go to another page. */
type Routes = {
  /** The path of the open page, for example "/members". */
  path: string;
  /** The address that a link to `path` gets. */
  hrefFor(path: string): string;
  /** Opens a page without a new request to the server. Null lets the browser follow the link. */
  go: ((path: string) => void) | null;
};

const RoutesContext = createContext<Routes>({ path: "/", hrefFor: (path) => path, go: null });

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("popstate", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("popstate", listener);
  };
}

/** Opens a page of the site and puts the address in the history of the browser. */
export function goTo(path: string) {
  if (path !== location.pathname) {
    history.pushState(null, "", path);
    for (const listener of listeners) {
      listener();
    }
  }
  window.scrollTo(0, 0);
}

/** The routes of the real site: the path is the path of the address. */
export function BrowserRoutes({ children }: { children: ReactNode }) {
  const path = useSyncExternalStore(subscribe, () => location.pathname);
  const routes = useMemo(() => ({ path, hrefFor: (to: string) => to, go: goTo }), [path]);
  return <RoutesContext value={routes}>{children}</RoutesContext>;
}

/** Routes with a fixed path and other addresses, for a page that is not the real site. */
export function FixedRoutes({
  path,
  hrefFor,
  children,
}: {
  path: string;
  hrefFor(path: string): string;
  children: ReactNode;
}) {
  const routes = useMemo(() => ({ path, hrefFor, go: null }), [path, hrefFor]);
  return <RoutesContext value={routes}>{children}</RoutesContext>;
}

export const usePath = () => useContext(RoutesContext).path;

/** Gives a function that opens a page of the site, for example after the site saved a form. */
export function useGo() {
  const { hrefFor, go } = useContext(RoutesContext);
  return (path: string) => (go !== null ? go(path) : location.assign(hrefFor(path)));
}

/**
 * A link to a page of the site. With `mark`, the link says when its page is the open page.
 * `isOpen` tells the link that a page below its page is open: the menu uses it.
 */
export function PageLink({
  to,
  mark = true,
  isOpen,
  onClick,
  ...rest
}: { to: string; mark?: boolean; isOpen?: boolean } & Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "href"
>) {
  const { path, hrefFor, go } = useContext(RoutesContext);
  function open(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    const plain = event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey);
    if (go !== null && plain && !event.defaultPrevented) {
      event.preventDefault();
      go(to);
    }
  }
  return (
    <a
      href={hrefFor(to)}
      aria-current={mark && path === to ? "page" : isOpen === true ? "true" : undefined}
      onClick={open}
      {...rest}
    />
  );
}
