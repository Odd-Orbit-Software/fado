import type { TreePerson } from "@app/shared";
import { PageLink } from "../../lib/route.tsx";
import { ButtonLink, PageTitle, uiStyles as ui } from "../../ui/ui.tsx";
import { firstName } from "../people/words.ts";
import styles from "./Stories.module.css";
import { byTime, namesWords, type StorySummary, storyYear, whenWords } from "./words.ts";

/** One story in a list: the title, the start of the text and one line about it. */
export function StoryRow({
  story,
  people,
  showDate = false,
}: {
  story: StorySummary;
  people: ReadonlyMap<string, TreePerson>;
  /** Shows when the story happened. A list by year shows the month and the day only. */
  showDate?: boolean;
}) {
  const names = story.people.flatMap((id) => {
    const person = people.get(id);
    return person === undefined ? [] : [firstName(person)];
  });
  const line = [
    showDate ? whenWords(story) : "",
    names.length > 0 ? `With ${namesWords(names)}` : "",
    story.createdByName !== null ? `${story.createdByName} wrote it` : "",
  ].filter((part) => part !== "");
  return (
    <PageLink to={`/stories/${story.id}`} className={styles.story} mark={false}>
      <b className={styles.storyTitle}>{story.title}</b>
      <span className={styles.excerpt}>{story.excerpt}</span>
      {line.length > 0 && <span className={styles.storyLine}>{line.join(". ")}.</span>}
    </PageLink>
  );
}

/** The family history: each story under the year in which it happened, the oldest year first. */
export function StoriesPage({
  stories,
  people,
}: {
  stories: readonly StorySummary[];
  people: readonly TreePerson[];
}) {
  const byId = new Map(people.map((person) => [person.id, person]));
  const years: { year: number | null; stories: StorySummary[] }[] = [];
  for (const story of byTime(stories)) {
    const year = storyYear(story);
    const last = years.at(-1);
    if (last !== undefined && last.year === year) {
      last.stories.push(story);
    } else {
      years.push({ year, stories: [story] });
    }
  }

  return (
    <div className={styles.page}>
      <div className={ui.narrow}>
        <PageTitle>Stories</PageTitle>
        <p className={ui.pageText}>
          {stories.length === 0
            ? "The family has no stories yet. Write what you remember: a day, a house, a person. A short story is enough."
            : `${stories.length === 1 ? "1 story" : `${stories.length} stories`}, the oldest first. Each member can write a story and can change each story.`}
        </p>
        <p className={ui.pageText}>
          <PageLink className={ui.plain} to="/recipes" mark={false}>
            Show the recipes of the family
          </PageLink>
        </p>
        <p className={styles.write}>
          <ButtonLink to="/stories/new">Write a story</ButtonLink>
        </p>
      </div>

      <ol className={styles.years}>
        {years.map(({ year, stories: inYear }) => (
          <li key={year ?? "none"} className={styles.yearGroup}>
            <h2 className={year === null ? styles.noYear : styles.yearFigure}>
              {year ?? "No date"}
            </h2>
            <ul className={styles.inYear}>
              {inYear.map((story) => (
                <li key={story.id}>
                  <StoryRow story={story} people={byId} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
