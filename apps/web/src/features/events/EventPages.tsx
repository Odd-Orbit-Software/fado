import type { EventFields, TreeData } from "@app/shared";
import type { ReactNode } from "react";
import { useGo } from "../../lib/route.tsx";
import { ButtonLink, PageTitle, uiStyles as ui } from "../../ui/ui.tsx";
import { EventForm } from "./EventForm.tsx";
import { EventPage } from "./EventPage.tsx";
import { EventsPage } from "./EventsPage.tsx";
import { FeedPage } from "./FeedPage.tsx";
import type { EventSummary, EventView } from "./words.ts";

const EVENT = /^\/events\/([^/]+)(\/edit)?$/;

/** True for the address of a page of the events. */
export const isEventPath = (path: string) => path === "/events" || EVENT.test(path);

/** The id of the event whose page is open. Null for the list, for a new event and for other pages. */
export function openEventId(path: string) {
  const id = EVENT.exec(path)?.[1];
  return id === undefined || id === "new" || id === "calendar" ? null : id;
}

/** The address of the page that puts the family calendar on a phone. */
export const FEED_PATH = "/events/calendar";

/** What the pages of the events ask the site to do. `tell` sends an email to the family. */
export type EventActions = {
  /** Gives the id of the new event. */
  create(fields: EventFields, tell: boolean): Promise<string>;
  update(eventId: string, fields: EventFields, tell: boolean): Promise<void>;
  remove(eventId: string, tell: boolean): Promise<void>;
  restore(eventId: string): Promise<void>;
  answer(eventId: string, going: boolean): Promise<void>;
  /** Makes a new address for the family calendar of the member. */
  makeFeed(): Promise<void>;
  stopFeed(): Promise<void>;
};

function Wait({ title, text, back }: { title: string; text: string; back?: boolean }) {
  return (
    <div className={ui.narrow}>
      <PageTitle>{title}</PageTitle>
      <p className={ui.pageText}>{text}</p>
      {back === true && (
        <p className={ui.pageText}>
          <ButtonLink to="/events" plain>
            Go to the events
          </ButtonLink>
        </p>
      )}
    </div>
  );
}

type Loaded<T> = T | "loading" | "problem";

/**
 * Finds the page of the events for an address: the calendar, one event, or the form.
 * `event` is the event of the address. It is "none" when the site has no such event.
 */
export function useEventPage({
  path,
  events,
  event,
  tree,
  today,
  calendarHref,
  feed,
  actions,
}: {
  path: string;
  /** The address of the family calendar of the member. `url` is null when the member has none. */
  feed: Loaded<{ url: string | null }>;
  events: Loaded<readonly EventSummary[]>;
  event: Loaded<EventView | "none">;
  /** The tree gives the birthdays. The calendar does not wait for it. */
  tree: TreeData | null;
  /** The day of today, in the form "2027-01-08". */
  today: string;
  calendarHref(eventId: string): string;
  actions: EventActions;
}): { title: string; page: ReactNode } | null {
  const go = useGo();
  if (!isEventPath(path)) {
    return null;
  }
  const waiting = (state: "loading" | "problem") => ({
    title: "Events",
    page: (
      <Wait
        title="Events"
        text={
          state === "loading" ? "One moment." : "We could not get the events. Load the page again."
        }
      />
    ),
  });

  if (path === "/events") {
    return typeof events === "string"
      ? waiting(events)
      : { title: "Events", page: <EventsPage events={events} tree={tree} today={today} /> };
  }
  if (path === "/events/new") {
    return {
      title: "Add an event",
      page: (
        <EventForm
          key={path}
          event={null}
          today={today}
          backTo="/events"
          onSave={async (fields, tell) => go(`/events/${await actions.create(fields, tell)}`)}
        />
      ),
    };
  }
  if (path === FEED_PATH) {
    const title = "The family calendar on your phone";
    return {
      title,
      page:
        typeof feed === "string" ? (
          <Wait
            title={title}
            text={
              feed === "loading"
                ? "One moment."
                : "We could not get your address. Load the page again."
            }
            back
          />
        ) : (
          <FeedPage url={feed.url} onMake={actions.makeFeed} onStop={actions.stopFeed} />
        ),
    };
  }
  if (event === "loading" || event === "problem") {
    return waiting(event);
  }
  if (event === "none") {
    return {
      title: "This event does not exist",
      page: <Wait title="This event does not exist" text="A member possibly cancelled it." back />,
    };
  }
  const home = `/events/${event.id}`;
  if (path.endsWith("/edit")) {
    return {
      title: "Change the event",
      page: (
        <EventForm
          key={path}
          event={event}
          today={today}
          backTo={home}
          onSave={async (fields, tell) => {
            await actions.update(event.id, fields, tell);
            go(home);
          }}
          onRemove={(tell) => actions.remove(event.id, tell)}
          onRestore={async () => {
            await actions.restore(event.id);
            go(home);
          }}
        />
      ),
    };
  }
  return {
    title: event.title,
    page: (
      <EventPage
        key={event.id}
        event={event}
        today={today}
        calendarHref={calendarHref(event.id)}
        onAnswer={(going) => actions.answer(event.id, going)}
      />
    ),
  };
}
