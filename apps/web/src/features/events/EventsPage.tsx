import { eventDayWords, type FamilyDay, familyDays, ordinalWord, type TreeData } from "@app/shared";
import { useState } from "react";
import { PageLink } from "../../lib/route.tsx";
import { TrunkMark } from "../../ui/Trunk.tsx";
import { ButtonLink, Check, PageTitle, Section, uiStyles as ui } from "../../ui/ui.tsx";
import styles from "./Events.module.css";
import { dayNumber, type EventSummary, eventLine, monthWords, weekdayWords } from "./words.ts";

const SHOW_KEY = "events-show-birthdays";

/** Reads the choice of the member to see the birthdays. A browser that keeps nothing shows them. */
function readShow() {
  try {
    return localStorage.getItem(SHOW_KEY) !== "no";
  } catch {
    return true;
  }
}

/** One entry of a day: an event with its line, or a birthday or an anniversary in one quiet line. */
function Entry({ day }: { day: FamilyDay<EventSummary> }) {
  if (day.kind === "event") {
    return (
      <PageLink to={`/events/${day.event.id}`} className={styles.event} mark={false}>
        <b className={styles.eventName}>{day.event.title}</b>
        <span className={styles.eventLine}>{eventLine(day.event)}</span>
      </PageLink>
    );
  }
  if (day.kind === "birthday") {
    return (
      <PageLink to={`/person/${day.personId}`} className={styles.family} mark={false}>
        <TrunkMark of={{ id: day.personId, rings: day.age - 1 }} />
        <span>
          <b className={styles.familyName}>{day.name}</b> turns {day.age}
        </span>
      </PageLink>
    );
  }
  return (
    <p className={styles.family}>
      <span>
        <b className={styles.familyName}>
          {day.names[0]} and {day.names[1]}
        </b>
        : the {ordinalWord(day.years)} wedding anniversary
      </span>
    </p>
  );
}

/**
 * The family calendar: the events to come, with the birthdays and the wedding anniversaries
 * from the tree, month by month. The earlier events are at the end.
 */
export function EventsPage({
  events,
  tree,
  today,
}: {
  events: readonly EventSummary[];
  /** Null while the tree is not there. The page then shows only the events. */
  tree: TreeData | null;
  /** The day of today, in the form "2027-01-08". */
  today: string;
}) {
  const [showFamily, setShowFamily] = useState(readShow);
  const all = familyDays({ events, tree, from: today });
  const hasFamily = all.some((day) => day.kind !== "event");
  const coming = events.filter((event) => event.date >= today);
  const earlier = events.filter((event) => event.date < today).reverse();

  // The days of each month, and the entries of each day.
  const months: { key: string; days: { date: string; entries: FamilyDay<EventSummary>[] }[] }[] =
    [];
  for (const day of showFamily ? all : all.filter((one) => one.kind === "event")) {
    const key = day.date.slice(0, 7);
    let month = months.at(-1);
    if (month === undefined || month.key !== key) {
      month = { key, days: [] };
      months.push(month);
    }
    const last = month.days.at(-1);
    if (last !== undefined && last.date === day.date) {
      last.entries.push(day);
    } else {
      month.days.push({ date: day.date, entries: [day] });
    }
  }

  function show(on: boolean) {
    setShowFamily(on);
    try {
      localStorage.setItem(SHOW_KEY, on ? "yes" : "no");
    } catch {
      // A browser that keeps nothing still shows the choice on this page.
    }
  }

  return (
    <div className={styles.page}>
      <div className={ui.narrow}>
        <PageTitle>Events</PageTitle>
        <p className={ui.pageText}>
          {coming.length === 0
            ? "The family has no plans yet. Add a birthday party, a dinner or a day out. Each member can then say if they come."
            : `${coming.length === 1 ? "1 event" : `${coming.length} events`} to come. Each member can add an event and can say if they come.`}
        </p>
        <p className={styles.add}>
          <ButtonLink to="/events/new">Add an event</ButtonLink>
        </p>
        <p className={styles.feedLink}>
          <ButtonLink to="/events/calendar" plain>
            Put the family calendar on your phone
          </ButtonLink>
        </p>
        {hasFamily && (
          <p className={styles.show}>
            <Check
              label="Show the birthdays and the anniversaries from the tree"
              checked={showFamily}
              onChange={(event) => show(event.target.checked)}
            />
          </p>
        )}
      </div>

      <ol className={styles.months}>
        {months.map((month) => (
          <li key={month.key} className={styles.month}>
            <h2 className={styles.monthName}>{monthWords(`${month.key}-01`, today)}</h2>
            <ol className={styles.days}>
              {month.days.map((day) => (
                <li key={day.date} className={styles.day}>
                  <p className={styles.date}>
                    <span className={styles.figure}>{dayNumber(day.date)}</span>
                    <span className={styles.weekday}>
                      {day.date === today ? "Today" : weekdayWords(day.date)}
                    </span>
                  </p>
                  <ul className={styles.entries}>
                    {day.entries.map((entry) => (
                      <li
                        key={
                          entry.kind === "event"
                            ? entry.event.id
                            : entry.kind === "birthday"
                              ? entry.personId
                              : entry.partnershipId
                        }
                      >
                        <Entry day={entry} />
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          </li>
        ))}
      </ol>

      {earlier.length > 0 && (
        <Section title="Earlier events">
          <ul className={`${ui.rows} ${styles.earlierList}`}>
            {earlier.slice(0, 12).map((event) => (
              <li key={event.id}>
                <PageLink to={`/events/${event.id}`} className={styles.earlier} mark={false}>
                  <b>{event.title}</b>
                  <span>{eventDayWords(event.date)}</span>
                </PageLink>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
