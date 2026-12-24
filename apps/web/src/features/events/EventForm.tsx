import { type EventFields, eventFieldsSchema } from "@app/shared";
import { type FormEvent, useState } from "react";
import {
  Button,
  ButtonLink,
  Check,
  Field,
  PageTitle,
  Section,
  TextArea,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import type { EventView } from "./words.ts";

/**
 * The form that adds an event or changes an event. The member decides if the family gets an email.
 * A member cancels an event from this form, and can put it back from the same page.
 */
export function EventForm({
  event,
  today,
  backTo,
  onSave,
  onRemove,
  onRestore,
}: {
  /** The event to change. Null for a new event. */
  event: EventView | null;
  /** The day of today, in the form "2027-01-08". */
  today: string;
  backTo: string;
  onSave(fields: EventFields, tell: boolean): Promise<void>;
  onRemove?: ((tell: boolean) => Promise<void>) | undefined;
  onRestore?: (() => Promise<void>) | undefined;
}) {
  const [title, setTitle] = useState(event?.title ?? "");
  const [date, setDate] = useState(event?.date ?? "");
  const [time, setTime] = useState(event?.time ?? "");
  const [place, setPlace] = useState(event?.place ?? "");
  const [details, setDetails] = useState(event?.details ?? "");
  // The family always hears about a new event. A small change does not need an email.
  const [tell, setTell] = useState(event === null);
  const [tellCancel, setTellCancel] = useState(true);
  const [step, setStep] = useState<"form" | "sure" | "removed">("form");
  const save = useAction();
  const remove = useAction();
  const isOver = event !== null && event.date < today;

  function submit(submitted: FormEvent) {
    submitted.preventDefault();
    void save.run(async () => {
      const fields = eventFieldsSchema.safeParse({
        title,
        date,
        time: time === "" ? null : time.slice(0, 5),
        place,
        details,
      });
      if (!fields.success) {
        throw new Error(fields.error.issues[0]?.message ?? "Check the event.");
      }
      if (event === null && fields.data.date < today) {
        throw new Error("This day is in the past. Choose today or a day that comes.");
      }
      await onSave(fields.data, tell);
      return undefined;
    });
  }

  if (step === "removed" && event !== null) {
    return (
      <div className={ui.narrow}>
        <PageTitle>The event is cancelled</PageTitle>
        <p className={ui.pageText}>
          “{event.title}” is not in the list of events now. You can put it back from this page.
        </p>
        <div className={ui.stack} style={{ marginTop: "1.75rem" }}>
          {remove.message}
          <div className={ui.actions}>
            <Button
              quiet
              busy={remove.busy}
              onClick={() =>
                void remove.run(async () => {
                  await onRestore?.();
                  return undefined;
                })
              }
            >
              Put the event back
            </Button>
            <ButtonLink to="/events" plain>
              Go to the events
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>{event === null ? "Add an event" : "Change the event"}</PageTitle>
      <p className={ui.pageText}>
        {event === null
          ? "Say what it is and when it is. You can add the other facts later."
          : "Change the facts, then save."}
      </p>

      <form className={ui.stack} onSubmit={submit} noValidate style={{ marginTop: "1.75rem" }}>
        <Field
          label="Name of the event"
          hint="For example “Peg’s 90th birthday” or “Sunday dinner at Seán’s”."
          value={title}
          onChange={(typed) => setTitle(typed.target.value)}
          maxLength={120}
          autoComplete="off"
          aria-describedby={save.problemId}
        />
        <Field
          label="Day"
          type="date"
          value={date}
          min={event === null ? today : undefined}
          onChange={(typed) => setDate(typed.target.value)}
        />
        <Field
          label="Start time"
          hint="You can leave this empty."
          type="time"
          value={time}
          onChange={(typed) => setTime(typed.target.value)}
        />
        <Field
          label="Place"
          hint="An address, or words such as “At Peg’s house”. You can leave this empty."
          value={place}
          onChange={(typed) => setPlace(typed.target.value)}
          maxLength={160}
          autoComplete="off"
        />
        <TextArea
          label="More about the event"
          hint="For example what to bring. You can leave this empty."
          value={details}
          onChange={(typed) => setDetails(typed.target.value)}
          maxLength={4000}
          rows={4}
        />
        {!isOver && (
          <Check
            label={
              event === null
                ? "Send an email about the event to each member"
                : "Send an email about the change to each member"
            }
            checked={tell}
            onChange={(ticked) => setTell(ticked.target.checked)}
          />
        )}
        {save.message}
        <div className={ui.actions}>
          <Button type="submit" busy={save.busy}>
            {event === null ? "Add the event" : "Save the changes"}
          </Button>
          <ButtonLink to={backTo} plain>
            Go back, change nothing
          </ButtonLink>
        </div>
      </form>

      {event !== null && onRemove !== undefined && (
        <Section title={isOver ? "Remove the event" : "Cancel the event"}>
          <div className={ui.stack}>
            <p className={ui.text}>
              {isOver
                ? "This removes the event from the list of earlier events."
                : "This removes the event from the calendar of the family."}
            </p>
            {remove.message}
            {step === "sure" ? (
              <>
                {!isOver && (
                  <Check
                    label="Send an email to each member to say that the event is cancelled"
                    checked={tellCancel}
                    onChange={(ticked) => setTellCancel(ticked.target.checked)}
                  />
                )}
                <div className={ui.actions}>
                  <Button
                    busy={remove.busy}
                    onClick={() =>
                      void remove.run(async () => {
                        await onRemove(!isOver && tellCancel);
                        setStep("removed");
                        return undefined;
                      })
                    }
                  >
                    {isOver ? "Yes, remove the event" : "Yes, cancel the event"}
                  </Button>
                  <Button plain onClick={() => setStep("form")}>
                    Keep the event
                  </Button>
                </div>
              </>
            ) : (
              <Button quiet onClick={() => setStep("sure")}>
                {isOver ? "Remove the event" : "Cancel the event"}
              </Button>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
