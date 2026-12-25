import {
  buildKinGraph,
  displayName,
  lifeEventKey,
  lifeEvents,
  lifeOf,
  type ParentKind,
  relativesOf,
  type TreeData,
  type TreePerson,
} from "@app/shared";
import { useMemo, useRef, useState } from "react";
import { PageLink } from "../../lib/route.tsx";
import { Trunk } from "../../ui/Trunk.tsx";
import { Button, ButtonLink, PageTitle, Section, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import { PhotoGrid } from "../albums/Photos.tsx";
import type { PersonPhotoView } from "../albums/words.ts";
import { byTime, type StorySummary, storyYear } from "../stories/words.ts";
import styles from "./People.module.css";
import {
  FilesSection,
  type MediaActions,
  type PersonFileView,
  PictureActions,
  Portrait,
} from "./PersonMedia.tsx";
import { PersonRow } from "./PersonRow.tsx";
import { dateWords, dayOf, eventWords, firstName, kinWords, lifeYears } from "./words.ts";

const KIND_WORDS: Record<ParentKind, string> = {
  birth: "",
  adoptive: "Adoptive ",
  step: "Step-",
  foster: "Foster ",
};

const bySex = (person: TreePerson, female: string, male: string, other: string) =>
  person.sex === "female" ? female : person.sex === "male" ? male : other;

/** "Mother", "Adoptive father" or "Step-parent". */
function withKind(kind: ParentKind, word: string) {
  const before = KIND_WORDS[kind];
  return before === "" ? word : `${before}${word.toLocaleLowerCase()}`;
}

const join = (...parts: string[]) => parts.filter((part) => part !== "").join(". ");

/**
 * The page of one person: the name, the trunk with one ring for each year of the life,
 * what happened in the chosen year, the close family and the facts.
 */
export function PersonPage({
  tree,
  viewerPersonId,
  personId,
  now,
  files,
  photos,
  stories,
  recipes = [],
  media,
  onSetMe,
}: {
  tree: TreeData;
  /** The stories of the family. The page shows the stories that this person is in. */
  stories: readonly StorySummary[];
  /** The recipes of the family. The page shows the recipes of this person. */
  recipes?: readonly { id: string; title: string; personId: string | null; serves: string }[];
  /** The person who the member is. Null when the member did not say. */
  viewerPersonId: string | null;
  personId: string;
  now: Date;
  /** The photos that the person is in. Null while the site gets them. */
  photos: readonly PersonPhotoView[] | null;
  /** The files of the person. Null while the site gets them. */
  files: readonly PersonFileView[] | null;
  media: MediaActions;
  onSetMe(personId: string | null): Promise<void>;
}) {
  const today = dayOf(now);
  const person = tree.people.find((one) => one.id === personId);
  const graph = useMemo(() => buildKinGraph(tree), [tree]);
  const events = useMemo(() => lifeEvents(tree, personId, today), [tree, personId, today]);
  const family = useMemo(() => relativesOf(tree, personId), [tree, personId]);
  const life = person === undefined ? null : lifeOf(person, today);
  const myStories = useMemo(
    () => byTime(stories.filter((story) => story.people.includes(personId))),
    [stories, personId],
  );
  const myRecipes = useMemo(
    () =>
      recipes
        .filter((recipe) => recipe.personId === personId)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [recipes, personId],
  );
  const [chosen, setChosen] = useState<number | null>(null);
  const yearPanel = useRef<HTMLDivElement>(null);
  const me = useAction();

  if (person === undefined) {
    return (
      <div className={ui.narrow}>
        <PageTitle>This person is not on the tree</PageTitle>
        <p className={ui.pageText}>A member possibly removed the person.</p>
        <p className={ui.pageText}>
          <ButtonLink to="/tree" plain>
            Go to the tree
          </ButtonLink>
        </p>
      </div>
    );
  }

  const name = displayName(person);
  const first = firstName(person);
  const kin = kinWords(graph, viewerPersonId, person);
  const given = [person.givenName, person.familyName].filter(Boolean).join(" ");
  const also = [
    given !== name ? given : "",
    person.birthFamilyName !== null && person.birthFamilyName !== person.familyName
      ? `born ${person.birthFamilyName}`
      : "",
    lifeYears(person).replace(/^[BD]/, (letter) => letter.toLowerCase()),
  ]
    .filter((part) => part !== "")
    .join(", ");

  // The page opens on the newest year in which something happened.
  const year = chosen ?? events.at(-1)?.year ?? life?.endYear ?? 0;
  const inYear = events.filter((event) => event.year === year);
  const storiesInYear = myStories.filter((story) => storyYear(story) === year);
  // A ring has a dot when a story happened in that year of the life.
  const storyRings =
    life === null
      ? []
      : myStories.flatMap((story) => {
          const at = storyYear(story);
          return at === null || at < life.birthYear || at > life.endYear
            ? []
            : [Math.min(at - life.birthYear, life.rings - 1)];
        });
  const isMe = viewerPersonId === person.id;

  function choose(next: number) {
    setChosen(next);
  }

  return (
    <div className={styles.page}>
      <div className={`${styles.top} ${life !== null ? styles.withTrunk : ""}`}>
        <header className={styles.who}>
          <h1 className={styles.name}>{name}</h1>
          <div className={styles.under}>
            {person.pictureUrl != null && <Portrait url={person.pictureUrl} name={name} />}
            <div>
              {also !== "" && (
                <p className={styles.also}>{also.charAt(0).toUpperCase() + also.slice(1)}</p>
              )}
              {kin !== null && <p className={styles.kin}>{kin}</p>}
            </div>
          </div>
        </header>

        {life !== null && (
          <>
            <div className={styles.plate}>
              <Trunk
                of={{ id: person.id, rings: life.rings, birthYear: life.birthYear }}
                pick={Math.min(year - life.birthYear, life.rings - 1)}
                marks={storyRings}
                onPick={(ring) => choose(life.birthYear + ring)}
                label={`The trunk of ${first}: ${life.rings} ${life.rings === 1 ? "ring" : "rings"}, one for each year from ${life.birthYear}.${storyRings.length > 0 ? " A dot is a year with a story." : ""}`}
              />
            </div>
            <div className={styles.year} ref={yearPanel}>
              <p className={styles.yearLine}>
                <b>{year}</b>
                <span>
                  {year === life.birthYear
                    ? `The first ring of ${life.rings}.`
                    : year === life.endYear
                      ? person.isLiving
                        ? `${first} is ${life.rings}.`
                        : `The last ring of ${life.rings}.`
                      : `${first} turns ${year - life.birthYear}. Ring ${Math.min(year - life.birthYear + 1, life.rings)} of ${life.rings}.`}
                </span>
              </p>
              <input
                className={styles.slider}
                type="range"
                aria-label={`A year in the life of ${first}`}
                min={life.birthYear}
                max={life.endYear}
                value={year}
                onChange={(event) => choose(Number(event.target.value))}
              />
              <p className={styles.sliderEnds} aria-hidden="true">
                <span>{life.birthYear}</span>
                <span>{life.endYear}</span>
              </p>
              {inYear.length + storiesInYear.length > 0 ? (
                <ul className={styles.inYear}>
                  {inYear.map((event) => (
                    <li key={lifeEventKey(event)}>{eventWords(event, person)}</li>
                  ))}
                  {storiesInYear.map((story) => (
                    <li key={story.id}>
                      <span className={styles.storyWord}>A story: </span>
                      <PageLink to={`/stories/${story.id}`} mark={false}>
                        {story.title}
                      </PageLink>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className={ui.note}>The tree has no date in this year.</p>
              )}
              <p className={styles.askYear}>
                <ButtonLink to={`/person/${person.id}/ask/${year}`} plain>
                  Ask a member for a story of {year}
                </ButtonLink>
              </p>
            </div>
          </>
        )}
      </div>

      <div className={styles.columns}>
        <div>
          {life === null && (
            <Section title="The rings">
              <p className={ui.text}>
                {person.birthDate === null
                  ? `The tree does not know when ${first} was born. With a year of birth, this page shows one ring for each year of the life.`
                  : `The tree does not know when ${first} died. With that year, this page shows one ring for each year of the life.`}
              </p>
              <ButtonLink to={`/person/${person.id}/edit`} plain>
                Add the year
              </ButtonLink>
            </Section>
          )}

          <Section title={`The years of ${first}`}>
            {events.length === 0 ? (
              <p className={ui.text}>The tree has no dates of {first} yet.</p>
            ) : (
              <ol className={styles.years}>
                {events.map((event) => (
                  <li
                    key={lifeEventKey(event)}
                    className={event.milestone === undefined ? undefined : styles.ownYear}
                  >
                    <button
                      type="button"
                      className={styles.yearRow}
                      aria-pressed={life !== null && event.year === year}
                      onClick={() => {
                        choose(event.year);
                        yearPanel.current?.scrollIntoView({ block: "center", behavior: "smooth" });
                      }}
                    >
                      <span className={styles.yearOf}>{event.year}</span>
                      <span>{eventWords(event, person)}</span>
                    </button>
                    {event.milestone !== undefined && (
                      <ButtonLink
                        to={`/person/${person.id}/date/${event.milestone.id}`}
                        plain
                        aria-label={`Change the date: ${event.milestone.text}`}
                      >
                        Change
                      </ButtonLink>
                    )}
                  </li>
                ))}
              </ol>
            )}
            <p className={`${ui.actions} ${styles.afterList}`}>
              <ButtonLink to={`/person/${person.id}/date/new`} plain>
                Add a date
              </ButtonLink>
            </p>
          </Section>

          <Section title={`Stories with ${first}`}>
            {myStories.length === 0 ? (
              <p className={ui.text}>No story names {first} yet.</p>
            ) : (
              <ul className={styles.years}>
                {myStories.map((story) => (
                  <li key={story.id}>
                    <PageLink to={`/stories/${story.id}`} className={styles.yearRow} mark={false}>
                      <span className={styles.yearOf}>{storyYear(story) ?? ""}</span>
                      <span className={styles.storyName}>{story.title}</span>
                    </PageLink>
                  </li>
                ))}
              </ul>
            )}
            <p className={`${ui.actions} ${styles.afterList}`}>
              <ButtonLink to={`/stories/new/with/${person.id}`} plain>
                Write a story with {first}
              </ButtonLink>
              <ButtonLink to={`/person/${person.id}/ask`} plain>
                Ask a member for a story
              </ButtonLink>
            </p>
          </Section>

          <Section title={`Recipes of ${first}`}>
            {myRecipes.length === 0 ? (
              <p className={ui.text}>The site has no recipe of {first} yet.</p>
            ) : (
              <ul className={styles.years}>
                {myRecipes.map((recipe) => (
                  <li key={recipe.id}>
                    <PageLink
                      to={`/recipes/${recipe.id}`}
                      className={`${styles.yearRow} ${styles.recipeRow}`}
                      mark={false}
                    >
                      <span className={styles.storyName}>{recipe.title}</span>
                    </PageLink>
                  </li>
                ))}
              </ul>
            )}
            <p className={`${ui.actions} ${styles.afterList}`}>
              <ButtonLink to={`/recipes/new/of/${person.id}`} plain>
                Add a recipe of {first}
              </ButtonLink>
              <ButtonLink to={`/recipes/ask/${person.id}`} plain>
                Ask a member for a recipe
              </ButtonLink>
            </p>
          </Section>

          <Section title={`Photos with ${first}`}>
            {photos === null ? (
              <p className={ui.text}>One moment.</p>
            ) : photos.length === 0 ? (
              <p className={ui.text}>
                No photo shows {first} yet. Open a photo and add {first} below “In this photo”.
              </p>
            ) : (
              <div className={styles.photos}>
                <PhotoGrid photos={photos} toPhoto={(_id, photo) => photo.to} />
              </div>
            )}
          </Section>

          <Section title="Facts">
            <dl className={styles.facts}>
              {person.birthDate !== null || person.birthPlace !== null ? (
                <>
                  <dt>Born</dt>
                  <dd>
                    {[
                      person.birthDate !== null ? dateWords(person.birthDate) : "",
                      person.birthPlace ?? "",
                    ]
                      .filter((part) => part !== "")
                      .join(", ")}
                  </dd>
                </>
              ) : null}
              {!person.isLiving && (
                <>
                  <dt>Died</dt>
                  <dd>
                    {[
                      person.deathDate !== null ? dateWords(person.deathDate) : "",
                      person.deathPlace ?? "",
                    ]
                      .filter((part) => part !== "")
                      .join(", ") || "The tree does not have the date."}
                  </dd>
                </>
              )}
              {given !== name && (
                <>
                  <dt>Full name</dt>
                  <dd>{given}</dd>
                </>
              )}
              {person.birthFamilyName !== null && (
                <>
                  <dt>Family name at birth</dt>
                  <dd>{person.birthFamilyName}</dd>
                </>
              )}
              {person.knownAs !== null && (
                <>
                  <dt>Known as</dt>
                  <dd>{person.knownAs}</dd>
                </>
              )}
            </dl>
            <div className={`${ui.actions} ${styles.afterList}`}>
              <ButtonLink to={`/person/${person.id}/edit`} quiet>
                Change the facts
              </ButtonLink>
              <PictureActions
                hasPicture={person.pictureUrl != null}
                onSet={media.setPicture}
                onRemove={media.removePicture}
              />
            </div>
          </Section>
        </div>

        <div>
          <Section title="Family">
            {family.parents.length +
              family.partners.length +
              family.siblings.length +
              family.children.length ===
            0 ? (
              <p className={ui.text}>The tree shows no family for {first} yet.</p>
            ) : (
              <ul className={styles.rows}>
                {family.parents.map(({ person: parent, kind }) => (
                  <li key={parent.id}>
                    <PersonRow
                      person={parent}
                      today={today}
                      text={join(
                        withKind(kind, bySex(parent, "Mother", "Father", "Parent")),
                        lifeYears(parent),
                      )}
                    />
                  </li>
                ))}
                {family.partners.map(({ person: partner, kind }) => (
                  <li key={partner.id}>
                    <PersonRow
                      person={partner}
                      today={today}
                      text={join(
                        kind === "married"
                          ? bySex(partner, "Wife", "Husband", "Married partner")
                          : "Partner",
                        lifeYears(partner),
                      )}
                    />
                  </li>
                ))}
                {family.siblings.map(({ person: sibling, half }) => (
                  <li key={sibling.id}>
                    <PersonRow
                      person={sibling}
                      today={today}
                      text={join(
                        `${half ? "Half-" : ""}${bySex(sibling, "sister", "brother", "sibling")}`.replace(
                          /^./,
                          (letter) => letter.toUpperCase(),
                        ),
                        lifeYears(sibling),
                      )}
                    />
                  </li>
                ))}
                {family.children.map(({ person: child, kind }) => (
                  <li key={child.id}>
                    <PersonRow
                      person={child}
                      today={today}
                      text={join(
                        withKind(kind, bySex(child, "Daughter", "Son", "Child")),
                        lifeYears(child),
                      )}
                    />
                  </li>
                ))}
              </ul>
            )}
            {family.parents.length + family.partners.length + family.children.length > 0 && (
              <div className={`${ui.actions} ${styles.afterList}`}>
                <ButtonLink to={`/tree/from/${person.id}`} plain>
                  Show this family as a drawing
                </ButtonLink>
              </div>
            )}
            <div
              className={`${ui.actions} ${
                family.parents.length + family.partners.length + family.children.length > 0
                  ? ""
                  : styles.afterList
              }`}
            >
              <ButtonLink to={`/person/${person.id}/add/parent`} plain>
                Add a parent
              </ButtonLink>
              <ButtonLink to={`/person/${person.id}/add/partner`} plain>
                Add a partner
              </ButtonLink>
              <ButtonLink to={`/person/${person.id}/add/child`} plain>
                Add a child
              </ButtonLink>
              {family.parents.length +
                family.partners.length +
                family.siblings.length +
                family.children.length >
                0 && (
                <ButtonLink to={`/person/${person.id}/family`} plain>
                  Remove a link
                </ButtonLink>
              )}
            </div>
          </Section>

          <FilesSection
            first={first}
            files={files}
            onAdd={media.addFile}
            onRemove={media.removeFile}
          />

          {(isMe || viewerPersonId === null) && (
            <Section title={isMe ? "This is you" : `Are you ${first}?`}>
              <div className={ui.stack}>
                <p className={ui.text}>
                  {isMe
                    ? "The tree shows each person as your relative, for example “Your grandmother”."
                    : "Tell the site, and the tree shows each person as your relative, for example “Your grandmother”."}
                </p>
                {me.message}
                <Button
                  quiet
                  busy={me.busy}
                  onClick={() =>
                    void me.run(async () => {
                      await onSetMe(isMe ? null : person.id);
                      return undefined;
                    })
                  }
                >
                  {isMe ? "This is not me" : "This is me"}
                </Button>
              </div>
            </Section>
          )}
        </div>
      </div>
    </div>
  );
}
