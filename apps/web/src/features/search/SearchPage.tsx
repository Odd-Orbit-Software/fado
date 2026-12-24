import { type FormEvent, useEffect, useRef, useState } from "react";
import { Field, GoRow, PageTitle, Section, uiStyles as ui } from "../../ui/ui.tsx";
import { dateWords, lifeYears } from "../people/words.ts";
import styles from "./Search.module.css";

/** What the site found for the words of the member. */
export type SearchResults = {
  people: readonly {
    id: string;
    name: string;
    birthDate: string | null;
    deathDate: string | null;
    isLiving: boolean;
  }[];
  stories: readonly { id: string; title: string; date: string | null; text: string }[];
  recipes: readonly { id: string; title: string; text: string }[];
  albums: readonly { id: string; name: string; date: string | null }[];
  photos: readonly { id: string; caption: string; to: string; from: string; smallUrl: string }[];
  events: readonly { id: string; title: string; date: string; time: string | null }[];
};

const KEY = "search";

/** The words that the member typed last in this tab of the browser. */
function lastText() {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

const isEmpty = (found: SearchResults) =>
  found.people.length +
    found.stories.length +
    found.recipes.length +
    found.albums.length +
    found.photos.length +
    found.events.length ===
  0;

/**
 * The search of the site. The member types a name or a word. The page shows the people,
 * the stories, the recipes, the albums, the photos and the events with that word.
 */
export function SearchPage({
  onFind,
  startText,
}: {
  onFind(text: string): Promise<SearchResults>;
  /** For the preview: the page starts with these words. */
  startText?: string;
}) {
  const [text, setText] = useState(startText ?? lastText);
  const [found, setFound] = useState<{ text: string; results: SearchResults } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const newest = useRef(0);
  const find = useRef(onFind);
  find.current = onFind;
  const words = text.trim();
  const canFind = words.length >= 2;

  // The page waits until the member stops typing. An answer to older words does not show.
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, words);
    } catch {
      // The search works with no memory of the last words.
    }
    newest.current += 1;
    const turn = newest.current;
    if (words.length < 2) {
      setFound(null);
      setProblem(null);
      return;
    }
    const timer = setTimeout(() => {
      find.current(words).then(
        (results) => {
          if (turn === newest.current) {
            setFound({ text: words, results });
            setProblem(null);
          }
        },
        (error: unknown) => {
          if (turn === newest.current) {
            setProblem(
              error instanceof Error ? error.message : "The site could not search. Try again.",
            );
          }
        },
      );
    }, 250);
    return () => clearTimeout(timer);
  }, [words]);

  const results = canFind ? (found?.results ?? null) : null;
  return (
    <div className={styles.page}>
      <PageTitle>Search</PageTitle>
      <search className={styles.form}>
        <form onSubmit={(event: FormEvent) => event.preventDefault()}>
          <Field
            label="A name or a word"
            hint="The site looks in the people, the stories, the recipes, the albums, the photos and the events."
            name="search"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </form>
      </search>

      <div aria-live="polite">
        {problem !== null && <p className={ui.pageText}>{problem}</p>}
        {results !== null && isEmpty(results) && problem === null && (
          <p className={ui.pageText}>
            The site found nothing for “{found?.text}”. Try one word, or a different spelling.
          </p>
        )}
      </div>

      {results !== null && results.people.length > 0 && (
        <Section title="People">
          <ul className={ui.rows}>
            {results.people.map((person) => {
              const years = lifeYears(person);
              return (
                <li key={person.id}>
                  <GoRow
                    to={`/person/${person.id}`}
                    label={person.name}
                    {...(years === "" ? {} : { text: years })}
                  />
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      {results !== null && results.stories.length > 0 && (
        <Section title="Stories">
          <ul className={ui.rows}>
            {results.stories.map((story) => (
              <li key={story.id}>
                <GoRow
                  to={`/stories/${story.id}`}
                  label={
                    story.date === null ? story.title : `${story.title}, ${dateWords(story.date)}`
                  }
                  text={story.text}
                />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {results !== null && results.recipes.length > 0 && (
        <Section title="Recipes">
          <ul className={ui.rows}>
            {results.recipes.map((recipe) => (
              <li key={recipe.id}>
                <GoRow to={`/recipes/${recipe.id}`} label={recipe.title} text={recipe.text} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {results !== null && results.albums.length > 0 && (
        <Section title="Albums">
          <ul className={ui.rows}>
            {results.albums.map((album) => (
              <li key={album.id}>
                <GoRow
                  to={`/photos/${album.id}`}
                  label={album.name}
                  {...(album.date === null ? {} : { text: dateWords(album.date) })}
                />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {results !== null && results.photos.length > 0 && (
        <Section title="Photos">
          <ul className={ui.rows}>
            {results.photos.map((photo) => (
              <li key={photo.id}>
                <img className={styles.picture} src={photo.smallUrl} alt="" loading="lazy" />
                <GoRow to={photo.to} label={photo.caption} text={`In “${photo.from}”`} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      {results !== null && results.events.length > 0 && (
        <Section title="Events">
          <ul className={ui.rows}>
            {results.events.map((event) => (
              <li key={event.id}>
                <GoRow
                  to={`/events/${event.id}`}
                  label={event.title}
                  text={
                    event.time === null
                      ? dateWords(event.date)
                      : `${dateWords(event.date)} at ${event.time}`
                  }
                />
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
