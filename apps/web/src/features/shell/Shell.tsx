import { familyInitials, type Inks } from "@app/shared";
import { type CSSProperties, type ReactNode, useEffect, useRef } from "react";
import { PageLink, usePath } from "../../lib/route.tsx";
import {
  EventsIcon,
  HomeIcon,
  PhotosIcon,
  SearchIcon,
  StoriesIcon,
  TreeIcon,
} from "../../ui/icons.tsx";
import { Initials } from "../../ui/ui.tsx";
import styles from "./Shell.module.css";

/** The five places of the site, in the order of the menu. */
export const PLACES = [
  { path: "/", label: "Home", icon: <HomeIcon /> },
  { path: "/photos", label: "Photos", icon: <PhotosIcon /> },
  { path: "/tree", label: "Tree", icon: <TreeIcon /> },
  { path: "/stories", label: "Stories", icon: <StoriesIcon /> },
  { path: "/events", label: "Events", icon: <EventsIcon /> },
] as const;

/** The first letter of the first name and of the last name: "Nora McKinney" gives "NM". */
export function memberInitials(name: string) {
  const words = name.split(/\s+/).filter((word) => /^\p{L}/u.test(word));
  const picked = words.length > 1 ? [words[0], words.at(-1)] : words;
  return picked.map((word) => (Array.from(word ?? "")[0] ?? "").toLocaleUpperCase()).join("");
}

/**
 * The frame of each page for a member who is logged in: the family, the menu with the five
 * places, the search and the member. On a phone the menu is a bar at the bottom of the screen.
 * On a wide screen all three are in a column on the left.
 * `title` is the name of the open page. The tab of the browser shows it.
 */
export function Shell({
  familyName,
  crestUrl,
  inks,
  memberName,
  title,
  guide,
  children,
}: {
  familyName: string;
  crestUrl: string | null;
  inks: Inks;
  memberName: string;
  title: string;
  /** The guide of the tour, when the tour is open. The page then has more room at its end. */
  guide?: ReactNode;
  children: ReactNode;
}) {
  const path = usePath();
  const hasGuide = guide !== undefined && guide !== null && guide !== false;
  const page = useRef<HTMLElement>(null);
  const lastPath = useRef(path);

  useEffect(() => {
    document.title = `${title} · ${familyName}`;
  }, [title, familyName]);

  // After the member goes to a page, a screen reader and the Tab key start at that page.
  useEffect(() => {
    if (lastPath.current !== path) {
      lastPath.current = path;
      // A member who uses the guide of the tour stays on its buttons when a step opens a page.
      if (document.activeElement?.closest("[data-tour]") != null) {
        return;
      }
      page.current?.focus({ preventScroll: true });
    }
  }, [path]);

  return (
    <div
      className={styles.shell}
      style={{ "--deep": inks.deep, "--bright": inks.bright } as CSSProperties}
    >
      <a className={styles.skip} href="#page">
        Go to the page
      </a>
      <header className={styles.frame}>
        <PageLink to="/" className={styles.family} mark={false}>
          {crestUrl !== null ? (
            <img className={styles.crest} src={crestUrl} alt="" />
          ) : (
            <span className={styles.monogram} aria-hidden="true">
              {familyInitials(familyName)}
            </span>
          )}
          <span className={styles.familyName}>{familyName}</span>
        </PageLink>
        <nav className={styles.menu} aria-label="Places">
          <ul className={styles.places}>
            {PLACES.map((place) => (
              <li key={place.path}>
                <PageLink
                  to={place.path}
                  className={styles.place}
                  // The page of a person is a page of the tree. The page of an album is a page of the photos.
                  // The recipes of the family are in the place of the stories.
                  isOpen={
                    (place.path === "/tree" && /^\/(tree|person)\//.test(path)) ||
                    (place.path === "/photos" && path.startsWith("/photos/")) ||
                    (place.path === "/stories" && /^\/(stories\/|recipes(\/|$))/.test(path)) ||
                    (place.path === "/events" && path.startsWith("/events/"))
                  }
                >
                  {place.icon}
                  {place.label}
                </PageLink>
              </li>
            ))}
          </ul>
        </nav>
        <PageLink to="/search" className={styles.search} aria-label="Search">
          <SearchIcon />
          <span aria-hidden="true">Search</span>
        </PageLink>
        <PageLink to="/you" className={styles.you} aria-label={`You: ${memberName}`}>
          <Initials>{memberInitials(memberName)}</Initials>
          <span className={styles.youName} aria-hidden="true">
            {memberName}
          </span>
        </PageLink>
      </header>
      <main
        className={`${styles.page} ${hasGuide ? styles.withGuide : ""}`}
        id="page"
        tabIndex={-1}
        ref={page}
      >
        {children}
      </main>
      {guide}
    </div>
  );
}
