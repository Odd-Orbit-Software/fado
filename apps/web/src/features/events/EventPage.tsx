import { eventDayWords, eventTimeWords } from "@app/shared";
import { Button, ButtonLink, PageTitle, Section, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import { dayWords } from "../stories/words.ts";
import styles from "./Events.module.css";
import { type EventView, nameList } from "./words.ts";

/**
 * The page of one event: when and where it is, what the member answers, and who comes.
 * A member answers with one button. An event of an earlier day has no buttons.
 */
export function EventPage({
  event,
  today,
  calendarHref,
  onAnswer,
}: {
  event: EventView;
  /** The day of today, in the form "2027-01-08". */
  today: string;
  /** The address of the calendar file of the event. */
  calendarHref: string;
  onAnswer(going: boolean): Promise<void>;
}) {
  const answer = useAction();
  const isOver = event.date < today;
  const send = (going: boolean) =>
    void answer.run(async () => {
      await onAnswer(going);
      return undefined;
    });
  const lists = [
    { label: isOver ? "Said yes" : "Going", names: event.going },
    { label: isOver ? "Said no" : "Not going", names: event.notGoing },
    { label: "No answer", names: event.noAnswer },
  ].filter((list) => list.names.length > 0);

  return (
    <div className={styles.one}>
      <PageTitle>{event.title}</PageTitle>
      <p className={styles.when}>
        {eventDayWords(event.date)}
        {event.time !== null && (
          <span className={styles.time}> at {eventTimeWords(event.time)}</span>
        )}
      </p>
      {event.place !== "" && <p className={styles.place}>{event.place}</p>}
      {event.details !== "" && (
        <div className={styles.details}>
          {event.details.split(/\n\s*\n/).map((part) => (
            <p key={part}>{part}</p>
          ))}
        </div>
      )}

      {!isOver && (
        <Section
          title={
            event.myAnswer === null
              ? "Are you going?"
              : event.myAnswer
                ? "You are going"
                : "You are not going"
          }
        >
          <div className={ui.stack}>
            {answer.message}
            {event.myAnswer === null ? (
              <div className={ui.actions}>
                <Button busy={answer.busy} onClick={() => send(true)}>
                  I’m going
                </Button>
                <Button plain busy={answer.busy} onClick={() => send(false)}>
                  Can’t make it
                </Button>
              </div>
            ) : (
              <Button plain busy={answer.busy} onClick={() => send(event.myAnswer !== true)}>
                {event.myAnswer
                  ? "Change the answer to “Can’t make it”"
                  : "Change the answer to “I’m going”"}
              </Button>
            )}
          </div>
        </Section>
      )}

      <Section title={isOver ? "The answers of the family" : "Who is going"}>
        <dl className={styles.answers}>
          {lists.map((list) => (
            <div key={list.label}>
              <dt>
                {list.label} <span className={styles.count}>{list.names.length}</span>
              </dt>
              <dd>{nameList(list.names)}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <div className={styles.foot}>
        <p className={ui.note}>
          {event.createdByName ?? "A member"} added this event on {dayWords(event.createdAt)}.
        </p>
        <div className={ui.actions}>
          <ButtonLink to={`/events/${event.id}/edit`} plain>
            Change the event
          </ButtonLink>
          {!isOver && (
            <a className={ui.plain} href={calendarHref} download="event.ics">
              Add to your calendar
            </a>
          )}
          <ButtonLink to="/events" plain>
            All events
          </ButtonLink>
        </div>
      </div>
    </div>
  );
}
