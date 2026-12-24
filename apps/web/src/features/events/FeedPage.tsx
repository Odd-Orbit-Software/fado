import { Button, ButtonLink, PageTitle, Section, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./Events.module.css";

/** Puts text on the clipboard of the device. */
async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    throw new Error("The browser did not copy it. Select the text and copy it yourself.");
  }
}

/**
 * The page that puts the family calendar in the calendar of a phone or of a computer.
 * The member gets an address that a calendar program reads again and again.
 */
export function FeedPage({
  url,
  onMake,
  onStop,
}: {
  /** The address of the calendar of the member. Null when the member has none. */
  url: string | null;
  onMake(): Promise<void>;
  onStop(): Promise<void>;
}) {
  const action = useAction();

  if (url === null) {
    return (
      <div className={ui.narrow}>
        <PageTitle>The family calendar on your phone</PageTitle>
        <p className={ui.pageText}>
          The calendar of your phone or computer can show the events, the birthdays and the wedding
          anniversaries of the family. It gets each new event with no work from you.
        </p>
        <p className={ui.pageText}>
          For this you get an address that is only yours. Your calendar reads the address a few
          times each day.
        </p>
        <div className={`${ui.stack} ${styles.feedActions}`}>
          {action.message}
          <div className={ui.actions}>
            <Button
              busy={action.busy}
              onClick={() =>
                void action.run(async () => {
                  await onMake();
                  return "This is your address.";
                })
              }
            >
              Make my address
            </Button>
            <ButtonLink to="/events" plain>
              Go back, change nothing
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>The family calendar on your phone</PageTitle>
      <p className={ui.pageText}>
        Give this address to the calendar of your phone or computer. The calendar then shows the
        events, the birthdays and the wedding anniversaries of the family.
      </p>

      <dl className={styles.feed}>
        <dt>Your address</dt>
        <dd>
          <span className={styles.feedUrl}>{url}</span>
          <Button
            quiet
            onClick={() =>
              void action.run(async () => {
                await copy(url);
                return "The address is copied.";
              })
            }
          >
            Copy the address
          </Button>
        </dd>
      </dl>
      {action.message}
      <p className={ui.text}>
        Keep the address private. A person who has it can read the events and the birthdays with no
        sign-in.
      </p>
      <p className={styles.feedActions}>
        <ButtonLink to="/events" plain>
          Go back to the events
        </ButtonLink>
      </p>

      <Section title="On an iPhone, an iPad or a Mac">
        <div className={ui.stack}>
          <p className={ui.text}>
            Push the button below. The Calendar app opens and asks if you want to subscribe.
          </p>
          <div>
            {/* The "webcal" address opens the calendar program of the device. */}
            <a className={`${ui.button} ${ui.quiet}`} href={url.replace(/^https?:/, "webcal:")}>
              Open in my calendar
            </a>
          </div>
        </div>
      </Section>

      <Section title="In Google Calendar">
        <ol className={styles.steps}>
          <li>Copy the address.</li>
          <li>On a computer, open Google Calendar.</li>
          <li>At “Other calendars”, push the plus sign. Then choose “From URL”.</li>
          <li>Put the address in the field and push “Add calendar”.</li>
        </ol>
        <p className={ui.text}>The calendar then also shows on an Android phone.</p>
      </Section>

      <Section title="In Outlook">
        <ol className={styles.steps}>
          <li>Copy the address.</li>
          <li>In the calendar of Outlook, choose “Add calendar”.</li>
          <li>Choose “Subscribe from web” and put the address in the field.</li>
        </ol>
      </Section>

      <Section title="Change the address">
        <div className={ui.stack}>
          <p className={ui.text}>
            Make a new address if a person has your address who must not have it. The old address
            stops immediately. Then give the new address to your calendar.
          </p>
          <Button
            quiet
            onClick={() =>
              void action.run(async () => {
                await onMake();
                return "You have a new address. The old address does not work now.";
              })
            }
          >
            Make a new address
          </Button>
          <p className={ui.text}>
            When you stop the address, your calendar gets no more events from the family.
          </p>
          <Button
            quiet
            onClick={() =>
              void action.run(async () => {
                await onStop();
                return undefined;
              })
            }
          >
            Stop the address
          </Button>
        </div>
      </Section>
    </div>
  );
}
