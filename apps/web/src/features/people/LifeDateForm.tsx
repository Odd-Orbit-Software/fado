import {
  type Milestone,
  type MilestoneFields,
  milestoneFieldsSchema,
  type TreePerson,
} from "@app/shared";
import { type FormEvent, useState } from "react";
import { DateFields, toDate, toParts } from "../../ui/DateFields.tsx";
import { Button, ButtonLink, Field, PageTitle, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import { firstName } from "./words.ts";

/**
 * The form for one date in the life of a person, for example "Moved to Dublin".
 * The tree gives the births, the weddings and the deaths itself. This form is for the other dates.
 */
export function LifeDateForm({
  person,
  before,
  backTo,
  onSave,
  onRemove,
}: {
  person: TreePerson;
  /** The date to change. Null for a new date. */
  before: Milestone | null;
  /** The page that the member goes back to. */
  backTo: string;
  onSave(fields: MilestoneFields): Promise<void>;
  /** Only for a date that is on the tree. */
  onRemove?: (() => Promise<void>) | undefined;
}) {
  const first = firstName(person);
  const [text, setText] = useState(before?.text ?? "");
  const [when, setWhen] = useState(toParts(before?.date ?? null));
  const save = useAction();
  const remove = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    void save.run(async () => {
      if (text.trim() === "") {
        throw new Error("Say what happened.");
      }
      const date = toDate(when, "date");
      if (date === null) {
        throw new Error("Type the year. The day and the month are not necessary.");
      }
      const fields = milestoneFieldsSchema.safeParse({ date, text });
      if (!fields.success) {
        throw new Error(fields.error.issues[0]?.message ?? "Check what you typed, then try again.");
      }
      await onSave(fields.data);
      return undefined;
    });
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>
        {before === null
          ? `Add a date to the life of ${first}`
          : `Change a date in the life of ${first}`}
      </PageTitle>
      <p className={ui.pageText}>
        The tree already has the births, the weddings and the deaths. Add the other dates here.
      </p>

      <form className={ui.stack} onSubmit={submit} noValidate style={{ marginTop: "1.75rem" }}>
        <Field
          label="What happened?"
          hint="For example “Moved to Dublin” or “Finished college”."
          name="what"
          autoComplete="off"
          maxLength={200}
          value={text}
          onChange={(event) => setText(event.target.value)}
          problemId={save.problemId}
        />
        <DateFields legend="When?" value={when} onChange={setWhen} />
        {save.message}
        <div className={ui.actions}>
          <Button type="submit" busy={save.busy}>
            {save.busy ? "Saving…" : before === null ? "Add the date" : "Save the date"}
          </Button>
          <ButtonLink to={backTo} plain>
            Go back, change nothing
          </ButtonLink>
        </div>
      </form>

      {onRemove !== undefined && (
        <div className={ui.stack} style={{ marginTop: "2.5rem" }}>
          {remove.message}
          <div>
            <Button
              plain
              busy={remove.busy}
              onClick={() =>
                void remove.run(async () => {
                  await onRemove();
                  return undefined;
                })
              }
            >
              Remove this date
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
