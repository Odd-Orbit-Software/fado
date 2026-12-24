import { type Birthday, type NextBirthday, ordinalWord } from "@app/shared";
import { PageLink } from "../../lib/route.tsx";
import { Trunk, TrunkMark, type TrunkOf } from "../../ui/Trunk.tsx";
import { Button, ButtonLink, GoRow, Section, uiStyles as ui } from "../../ui/ui.tsx";
import styles from "./Home.module.css";

/** What the home page shows first: the event or the birthday that comes next. */
export type HomeLead = {
  /** The day, for example "Saturday 16 January". */
  when: string;
  name: string;
  text: string;
  /** The trunk of the person of the day, with a sentence for a member who cannot see it. */
  trunk: (TrunkOf & { label: string }) | null;
  /** The address of the page of the event. A birthday has none. */
  to?: string | undefined;
  /** The answer of the member to the event. Null when the member did not answer. */
  answer?: boolean | null | undefined;
  /** The member can answer an event. A birthday has no answer. */
  onAnswer?: ((going: boolean) => void) | undefined;
};

/** One of the next events, as a row of the home page. */
export type HomeEvent = { id: string; name: string; when: string };

export type HomeAlbum = {
  name: string;
  text: string;
  /** The address of the page of the album. */
  to?: string;
  pictures: { url: string; alt: string }[];
};
export type HomeStory = {
  name: string;
  text: string;
  by: string;
  /** The address of the page of the story. */
  to?: string;
};

/** The newest recipe of the family, as the home page shows it. */
export type HomeRecipe = HomeStory;

/** The work that a new site still needs. The home page shows it to a member who is alone on the site. */
export type FirstSteps = { addCrest: boolean; setPassword: boolean };

const monthName = (date: Date) => new Intl.DateTimeFormat("en-GB", { month: "long" }).format(date);

/** A day in words, for example "Saturday 16 January". */
const longDay = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long" })
    .format(date)
    .replace(",", "");

const isSameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();

/** The lead of the home page for the next birthday in the family. */
export function birthdayLead(next: NextBirthday, today: Date): HomeLead {
  const date = new Date(next.year, next.month - 1, next.day);
  const rings = next.age - 1;
  const position = ordinalWord(next.age);
  return {
    when: isSameDay(date, today)
      ? "Today"
      : `${longDay(date)}${next.year === today.getFullYear() ? "" : ` ${next.year}`}`,
    name: `${next.name} turns ${next.age}`,
    text: `Each ring is one year. The gold ring is the ${position}.`,
    trunk: {
      id: next.personId,
      rings,
      birthYear: next.birthYear,
      label:
        rings === 0
          ? "The start of a tree trunk, with a gold ring for the first year."
          : `A tree trunk with ${rings} ${rings === 1 ? "ring" : "rings"}, one for each year from ${next.birthYear}, and a gold ring for the ${position} year.`,
    },
  };
}

const GREETINGS = [
  [5, "Hello,"],
  [12, "Good morning,"],
  [18, "Good afternoon,"],
  [24, "Good evening,"],
] as const;

/** The greeting at the top of the home page, with the first name of the member and the date. */
function Hello({ name, now }: { name: string; now: Date }) {
  const first = name.trim().split(/\s+/)[0] ?? name;
  const greeting = GREETINGS.find(([before]) => now.getHours() < before)?.[1] ?? "Hello,";
  return (
    <div className={styles.hello}>
      <h1>
        <span className={styles.greeting}>{greeting}</span>{" "}
        <span className={`${styles.name} ${Array.from(first).length > 7 ? styles.longName : ""}`}>
          {first}
        </span>
      </h1>
      <p className={styles.date}>{longDay(now)}</p>
    </div>
  );
}

/** When a birthday of this month is, as seen from today. */
function birthdayLine(birthday: Birthday, today: Date) {
  const date = new Date(today.getFullYear(), today.getMonth(), birthday.day);
  if (isSameDay(date, today)) {
    return `Turns ${birthday.age} today`;
  }
  return `${date < today ? "Turned" : "Turns"} ${birthday.age} on ${longDay(date)}`;
}

/**
 * The home page, "Today in the family": what is next and what is new, on one short page.
 * It starts with the trunk of the person whose birthday is next.
 */
export function HomePage({
  memberName,
  today,
  firstSteps,
  needsWho = false,
  lead,
  events = [],
  birthdays,
  album,
  story,
  recipe = null,
  memberCount,
}: {
  memberName: string;
  today: Date;
  /** True when the site does not know which person of the tree the member is. */
  needsWho?: boolean;
  /** Null when the site has more than one member. */
  firstSteps: FirstSteps | null;
  /** Null when the family has no event and no birthday to come. */
  lead: HomeLead | null;
  /** The events that come after the lead. The page shows three at most. */
  events?: readonly HomeEvent[];
  birthdays: readonly Birthday[] | "loading" | "problem";
  /** Null when the family has no album. The page then has no photo section. */
  album: HomeAlbum | null;
  /** Null when the family has no story. The page then has no story section. */
  story: HomeStory | null;
  /** Null when the family has no recipe. The page then has no recipe section. */
  recipe?: HomeRecipe | null;
  /** Null while the server has not answered. */
  memberCount: number | null;
}) {
  const month = monthName(today);
  const who = {
    to: "/you/tree",
    label: "Say who you are on the tree",
    text: "The tree then shows each person as your relative.",
  };
  const steps = [
    ...(needsWho ? [who] : []),
    { to: "/members", label: "Invite a relative", text: "They get an email with a link." },
    ...(firstSteps?.addCrest
      ? [{ to: "/settings", label: "Add the family crest", text: "It gives the site its colours." }]
      : []),
    ...(firstSteps?.setPassword
      ? [
          {
            to: "/you",
            label: "Set a password",
            text: "Only if you want one. A link by email always works.",
          },
        ]
      : []),
  ];
  const trunk = lead?.trunk ?? null;

  return (
    <>
      <div className={`${styles.hero} ${trunk !== null ? styles.withTrunk : ""}`}>
        <Hello name={memberName} now={today} />
        {trunk !== null && (
          <div className={`${styles.plate} ${trunk.rings < 45 ? styles.smallPlate : ""}`}>
            <Trunk of={trunk} next label={trunk.label} />
          </div>
        )}
        {lead !== null && (
          <div className={styles.lead}>
            <p className={styles.when}>{lead.when}</p>
            <h2 className={styles.leadName}>
              {lead.to === undefined ? (
                lead.name
              ) : (
                <PageLink to={lead.to} className={styles.leadLink} mark={false}>
                  {lead.name}
                </PageLink>
              )}
            </h2>
            <p className={styles.leadText}>{lead.text}</p>
            {lead.onAnswer !== undefined && (lead.answer ?? null) === null && (
              <div className={styles.answers}>
                <Button onClick={() => lead.onAnswer?.(true)}>I’m going</Button>
                <Button plain onClick={() => lead.onAnswer?.(false)}>
                  Can’t make it
                </Button>
              </div>
            )}
            {lead.to !== undefined && (lead.answer ?? null) !== null && (
              <p className={styles.answered}>
                {lead.answer === true ? "You are going." : "You are not going."}{" "}
                <ButtonLink to={lead.to} plain>
                  See the event
                </ButtonLink>
              </p>
            )}
          </div>
        )}
      </div>

      <div className={styles.columns}>
        <div>
          {firstSteps === null && needsWho && (
            <Section title="You and the tree">
              <ul className={`${ui.rows} ${styles.steps}`}>
                <li>
                  <GoRow {...who} />
                </li>
              </ul>
            </Section>
          )}
          {firstSteps !== null && (
            <Section title="First steps">
              <p className={ui.text}>You are the first one here. Bring the family in.</p>
              <ul className={`${ui.rows} ${styles.steps}`}>
                {steps.map((step) => (
                  <li key={step.to}>
                    <GoRow {...step} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {events.length > 0 && (
            <Section title="Next events">
              <ul className={ui.rows}>
                {events.slice(0, 3).map((event) => (
                  <li key={event.id}>
                    <GoRow to={`/events/${event.id}`} label={event.name} text={event.when} />
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {(firstSteps === null || (typeof birthdays !== "string" && birthdays.length > 0)) && (
            <Section title={`Birthdays in ${month}`}>
              {typeof birthdays === "string" || birthdays.length === 0 ? (
                <p className={ui.text}>
                  {birthdays === "loading"
                    ? "\u00a0"
                    : birthdays === "problem"
                      ? "We could not get the birthdays. Open this page again."
                      : `No birthdays in ${month}.`}
                </p>
              ) : (
                <ul>
                  {birthdays.map((birthday) => (
                    <li key={birthday.personId}>
                      <PageLink
                        to={`/person/${birthday.personId}`}
                        className={styles.person}
                        mark={false}
                      >
                        <TrunkMark of={{ id: birthday.personId, rings: birthday.age - 1 }} />
                        <span>
                          <b>{birthday.name}</b>
                          {birthdayLine(birthday, today)}
                        </span>
                      </PageLink>
                    </li>
                  ))}
                </ul>
              )}
            </Section>
          )}
        </div>

        <div>
          {album !== null && (
            <Section title="Newest photos">
              <div className={styles.shots}>
                {album.pictures.slice(0, 3).map((picture) => (
                  <img key={picture.url} src={picture.url} alt={picture.alt} />
                ))}
              </div>
              <h3 className={styles.itemName}>
                {album.to === undefined ? (
                  album.name
                ) : (
                  <PageLink to={album.to} mark={false}>
                    {album.name}
                  </PageLink>
                )}
              </h3>
              <p className={ui.note}>{album.text}</p>
            </Section>
          )}

          {story !== null && (
            <Section title="Newest story">
              <h3 className={styles.itemName}>
                {story.to === undefined ? (
                  story.name
                ) : (
                  <PageLink to={story.to} mark={false}>
                    {story.name}
                  </PageLink>
                )}
              </h3>
              <p className={styles.storyText}>{story.text}</p>
              <p className={ui.note}>{story.by}</p>
            </Section>
          )}

          {recipe !== null && (
            <Section title="Newest recipe">
              <h3 className={styles.itemName}>
                {recipe.to === undefined ? (
                  recipe.name
                ) : (
                  <PageLink to={recipe.to} mark={false}>
                    {recipe.name}
                  </PageLink>
                )}
              </h3>
              <p className={styles.storyText}>{recipe.text}</p>
              <p className={ui.note}>{recipe.by}</p>
            </Section>
          )}

          {/* The first steps already ask the member to invite a relative. */}
          {firstSteps === null && (
            <Section title="The family">
              <p className={ui.text}>
                {memberCount === null ? "\u00a0" : `${memberCount} members are here.`}
              </p>
              <ButtonLink to="/members" plain>
                Invite a relative
              </ButtonLink>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}
