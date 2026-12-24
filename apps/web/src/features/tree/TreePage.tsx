import {
  buildKinGraph,
  displayName,
  generationsOf,
  lifeOf,
  ordinalWord,
  type TreeData,
  type TreePerson,
} from "@app/shared";
import { useMemo, useState } from "react";
import { PageLink } from "../../lib/route.tsx";
import {
  Button,
  ButtonLink,
  Field,
  PageTitle,
  Section,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import { PersonRow } from "../people/PersonRow.tsx";
import { dayOf, kinWords, lifeYears } from "../people/words.ts";
import { type StorySummary, storyYear } from "../stories/words.ts";
import styles from "./Tree.module.css";

/** One action on the tree, from the record of the site. */
export type TreeChange = {
  actionId: string;
  /** What the member did, for example "added Peg Daly". */
  summary: string;
  createdAt: string | Date;
  undoneAt: string | Date | null;
  byName: string | null;
};

const great = (count: number) => (count > 3 ? `${count}× great-` : "great-".repeat(count));

/** The name of a generation, from where the member is on the tree. */
function generationName(steps: number) {
  if (steps === 0) {
    return "Your generation";
  }
  const far = Math.abs(steps);
  const word = steps < 0 ? "parents" : "children";
  const kin = far === 1 ? word : `${great(far - 2)}grand${word}`;
  return `The generation of your ${kin}`;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** Puts each person after the partners of that person, so a couple is together in the list. */
function coupleOrder(people: TreePerson[], tree: TreeData) {
  const byBirth = [...people].sort(
    (a, b) =>
      (a.birthDate ?? "9999").localeCompare(b.birthDate ?? "9999") ||
      displayName(a).localeCompare(displayName(b)),
  );
  const here = new Map(byBirth.map((person) => [person.id, person]));
  const done = new Set<string>();
  const ordered: TreePerson[] = [];
  for (const person of byBirth) {
    if (done.has(person.id)) {
      continue;
    }
    done.add(person.id);
    ordered.push(person);
    for (const pair of tree.partnerships) {
      const otherId =
        pair.personAId === person.id
          ? pair.personBId
          : pair.personBId === person.id
            ? pair.personAId
            : null;
      const other = otherId === null ? undefined : here.get(otherId);
      if (other !== undefined && !done.has(other.id)) {
        done.add(other.id);
        ordered.push(other);
      }
    }
  }
  return ordered;
}

const dateWords = (date: string | Date) =>
  new Date(date).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

/**
 * The family tree: all the people, one generation after the other, each with a small trunk.
 * The year control shows the family as it was in an earlier year.
 */
export function TreePage({
  tree,
  viewerPersonId,
  now,
  changes,
  stories,
  onUndo,
}: {
  tree: TreeData;
  /** The stories of the family. The year control shows the stories of the chosen year. */
  stories: readonly StorySummary[];
  viewerPersonId: string | null;
  now: Date;
  /** The newest actions on the tree. Null while the site gets them. */
  changes: readonly TreeChange[] | null;
  onUndo(actionId: string): Promise<void>;
}) {
  const today = dayOf(now);
  const [year, setYear] = useState(today.year);
  const [find, setFind] = useState("");
  const graph = useMemo(() => buildKinGraph(tree), [tree]);
  const generation = useMemo(() => generationsOf(tree), [tree]);
  const undo = useAction();
  const [undoing, setUndoing] = useState<string | null>(null);

  const firstYear = Math.min(
    today.year,
    ...tree.people.flatMap((person) =>
      person.birthDate === null ? [] : [Number(person.birthDate.slice(0, 4))],
    ),
  );
  const isNow = year === today.year;
  const storiesInYear = stories.filter((story) => storyYear(story) === year);
  const wanted = find.trim().toLocaleLowerCase();
  const viewerGeneration = viewerPersonId === null ? undefined : generation.get(viewerPersonId);

  const rows = new Map<number, { person: TreePerson; text: string }[]>();
  let alive = 0;
  let found = 0;
  for (const [index, people] of [
    ...Map.groupBy(tree.people, (person) => generation.get(person.id) ?? 0),
  ].sort(([a], [b]) => a - b)) {
    for (const person of coupleOrder(people, tree)) {
      const life = lifeOf(person, today);
      const bornYear = person.birthDate === null ? null : Number(person.birthDate.slice(0, 4));
      // A person who is not born yet is not in the family of an earlier year.
      if (bornYear !== null && bornYear > year) {
        continue;
      }
      const diedYear = person.deathDate === null ? null : Number(person.deathDate.slice(0, 4));
      const isAlive =
        bornYear !== null && (person.isLiving || (diedYear !== null && diedYear >= year));
      if (isAlive) {
        alive += 1;
      }
      const names = [
        displayName(person),
        person.givenName,
        person.familyName,
        person.birthFamilyName,
      ]
        .filter(Boolean)
        .join(" ")
        .toLocaleLowerCase();
      if (wanted !== "" && !names.includes(wanted)) {
        continue;
      }
      found += 1;
      const kin = kinWords(graph, viewerPersonId, person) ?? "";
      const when =
        !isNow && isAlive && life !== null && bornYear !== null
          ? year === bornYear
            ? `Born in ${year}`
            : `Age\u00a0${year - bornYear}`
          : lifeYears(person);
      const list = rows.get(index) ?? [];
      list.push({ person, text: [kin, when].filter((part) => part !== "").join(". ") });
      rows.set(index, list);
    }
  }

  if (tree.people.length === 0) {
    return (
      <div className={ui.narrow}>
        <PageTitle>The family tree</PageTitle>
        <p className={ui.pageText}>
          The tree has no people yet. Start with yourself, then add your parents and your children.
        </p>
        <p className={ui.pageText}>
          <ButtonLink to="/tree/add">Add the first person</ButtonLink>
        </p>
        <p className={ui.pageText}>
          Does the family have a tree in a different program? An admin can add it as a GEDCOM file
          in the <PageLink to="/settings">site settings</PageLink>.
        </p>
      </div>
    );
  }

  const generations = new Set(generation.values()).size;
  return (
    <div className={styles.page}>
      <div className={styles.top}>
        <div>
          <PageTitle>The family tree</PageTitle>
          <p className={ui.pageText}>
            {plural(tree.people.length, "person", "people")} in{" "}
            {plural(generations, "generation", "generations")}. Each person has a trunk with one
            ring for each year of the life.
          </p>
          {viewerPersonId === null && (
            <p className={ui.pageText}>
              The tree does not know who you are. Open your own page and choose “This is me”. Then
              the tree shows each person as your relative.
            </p>
          )}
        </div>

        <div className={styles.controls}>
          <div className={styles.year}>
            <p className={styles.yearLine}>
              <span>The family in</span>
              <b>{year}</b>
            </p>
            <input
              className={styles.slider}
              type="range"
              aria-label="Show the family in this year"
              min={firstYear}
              max={today.year}
              value={year}
              onChange={(event) => setYear(Number(event.target.value))}
            />
            <p className={styles.yearNote}>
              <span>
                {isNow
                  ? `${plural(alive, "person is", "people are")} alive.`
                  : `${plural(alive, "person was", "people were")} alive. The trunks are as large as in ${year}.`}
              </span>
              {!isNow && (
                <Button plain onClick={() => setYear(today.year)}>
                  Go back to {today.year}
                </Button>
              )}
            </p>
            {storiesInYear.length > 0 && (
              <ul className={styles.yearStories}>
                {storiesInYear.map((story) => (
                  <li key={story.id}>
                    <span>A story from {year}: </span>
                    <PageLink to={`/stories/${story.id}`} mark={false}>
                      {story.title}
                    </PageLink>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <Field
            label="Find a person"
            type="search"
            value={find}
            onChange={(event) => setFind(event.target.value)}
            autoComplete="off"
          />
        </div>
      </div>

      {found === 0 && (
        <p className={`${ui.pageText} ${styles.none}`}>
          {wanted !== ""
            ? isNow
              ? "No person on the tree has this name."
              : `No person with this name was in the family in ${year}.`
            : `The tree has no person with a date in ${year} or before.`}
        </p>
      )}

      <div className={styles.generations}>
        {[...rows].map(([index, list]) => (
          <Section
            key={index}
            title={
              viewerGeneration !== undefined
                ? generationName(index - viewerGeneration)
                : `The ${ordinalWord(index + 1)} generation`
            }
          >
            <ul className={styles.rows}>
              {list.map(({ person, text }) => (
                <li key={person.id}>
                  <PersonRow
                    person={person}
                    text={text}
                    today={today}
                    inYear={isNow ? undefined : year}
                  />
                </li>
              ))}
            </ul>
          </Section>
        ))}
      </div>

      <div className={styles.below}>
        <Section title="Add to the tree">
          <div className={ui.stack}>
            <p className={ui.text}>
              To add a parent, a partner or a child, open the page of the relative. You can also add
              a person with no link to the family.
            </p>
            <ButtonLink to="/tree/add" quiet>
              Add a person
            </ButtonLink>
            <p className={ui.text}>
              <a className={ui.plain} href="/api/tree/gedcom" download="family-tree.ged">
                Get the tree as a GEDCOM file
              </a>
            </p>
          </div>
        </Section>

        <Section title="Newest changes">
          {changes === null ? (
            <p className={ui.note}>One moment.</p>
          ) : changes.length === 0 ? (
            <p className={ui.text}>Nobody changed the tree yet.</p>
          ) : (
            <>
              <p className={ui.text}>The site records each change. You can undo a change.</p>
              <ul className={styles.changes}>
                {changes.map((change) => (
                  <li key={change.actionId}>
                    <span className={styles.change}>
                      <b>
                        {change.byName ?? "A member"} {change.summary}.
                      </b>
                      <span>
                        {dateWords(change.createdAt)}
                        {change.undoneAt !== null && ". Undone."}
                      </span>
                    </span>
                    {change.undoneAt === null && (
                      <Button
                        plain
                        busy={undo.busy && undoing === change.actionId}
                        aria-label={`Undo: ${change.summary}`}
                        onClick={() => {
                          setUndoing(change.actionId);
                          void undo.run(async () => {
                            await onUndo(change.actionId);
                            return "The change is undone.";
                          });
                        }}
                      >
                        Undo
                      </Button>
                    )}
                  </li>
                ))}
              </ul>
              {undo.message}
            </>
          )}
        </Section>
      </div>
    </div>
  );
}
