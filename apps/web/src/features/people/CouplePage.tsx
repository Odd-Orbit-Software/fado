import { displayName, type PartialDate, type PartnershipKind, type TreePerson } from "@app/shared";
import { type FormEvent, useState } from "react";
import { DateFields, toDate, toParts } from "../../ui/DateFields.tsx";
import {
  Button,
  ButtonLink,
  Check,
  PageTitle,
  Section,
  SelectField,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import { dateWords, firstName } from "./words.ts";

/** The facts of two partners as a couple. */
export type CoupleFacts = {
  kind: PartnershipKind;
  /** For a married couple, the day of the wedding. */
  startDate: PartialDate | null;
  /** The day that the two parted. Null for a couple that did not part. */
  endDate: PartialDate | null;
};

/** One line about a couple, for example "Married on 12 September 1959". */
export function coupleWords({ kind, startDate, endDate }: CoupleFacts) {
  const start =
    startDate === null
      ? kind === "married"
        ? "Married"
        : "Partners, not married"
      : kind === "married"
        ? `Married ${startDate.length === 10 ? "on" : "in"} ${dateWords(startDate)}`
        : `Partners from ${dateWords(startDate)}`;
  return endDate === null ? start : `${start}. Parted in ${endDate.slice(0, 4)}`;
}

/**
 * The form for the facts of a couple. The day of the wedding gives the family
 * the wedding anniversary in the calendar.
 */
export function CouplePage({
  person,
  partner,
  couple,
  onSave,
  onRemove,
}: {
  /** The person whose page the member came from. */
  person: TreePerson;
  partner: TreePerson;
  couple: CoupleFacts;
  onSave(facts: CoupleFacts): Promise<void>;
  onRemove(): Promise<void>;
}) {
  const names = `${firstName(person)} and ${firstName(partner)}`;
  const backTo = `/person/${person.id}/edit`;
  const [kind, setKind] = useState(couple.kind);
  const [start, setStart] = useState(toParts(couple.startDate));
  const [hasEnd, setHasEnd] = useState(couple.endDate !== null);
  const [end, setEnd] = useState(toParts(couple.endDate));
  const [isRemoving, setIsRemoving] = useState(false);
  const save = useAction();
  const remove = useAction();
  const startName = kind === "married" ? "Date of the wedding" : "Date that they became partners";

  function submit(event: FormEvent) {
    event.preventDefault();
    void save.run(async () => {
      const endDate = hasEnd ? toDate(end, "end") : null;
      if (hasEnd && endDate === null) {
        throw new Error("Give the year that they parted, or clear “They parted”.");
      }
      await onSave({
        kind,
        startDate: toDate(start, kind === "married" ? "wedding" : "start"),
        endDate,
      });
      return undefined;
    });
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>{names}</PageTitle>
      <p className={ui.pageText}>
        The facts of {displayName(person)} and {displayName(partner)} as a couple. With the full
        date of a wedding, the calendar of the family shows the wedding anniversary each year.
      </p>

      <form className={ui.stack} onSubmit={submit} noValidate style={{ marginTop: "1.75rem" }}>
        <SelectField
          label="How are they together"
          value={kind}
          onChange={(event) => setKind(event.target.value as PartnershipKind)}
        >
          <option value="married">Married</option>
          <option value="partners">Partners, not married</option>
        </SelectField>
        <DateFields legend={startName} value={start} onChange={setStart} />
        <Check
          label="They parted"
          checked={hasEnd}
          onChange={(event) => setHasEnd(event.target.checked)}
        />
        {hasEnd && <DateFields legend="Date that they parted" value={end} onChange={setEnd} />}

        {save.message}
        <div className={ui.actions}>
          <Button type="submit" busy={save.busy}>
            Save the changes
          </Button>
          <ButtonLink to={backTo} plain>
            Go back, change nothing
          </ButtonLink>
        </div>
      </form>

      <Section title="Not a couple">
        <div className={ui.stack}>
          <p className={ui.text}>
            Are {names} not a couple? Then remove the link between them. The two people and their
            children stay on the tree.
          </p>
          {remove.message}
          {isRemoving ? (
            <>
              <p className={ui.text}>You can undo this in the list of changes on the tree page.</p>
              <div className={ui.actions}>
                <Button
                  busy={remove.busy}
                  onClick={() =>
                    void remove.run(async () => {
                      await onRemove();
                      return undefined;
                    })
                  }
                >
                  Yes, remove the link
                </Button>
                <Button plain onClick={() => setIsRemoving(false)}>
                  Keep the link
                </Button>
              </div>
            </>
          ) : (
            <div>
              <Button quiet onClick={() => setIsRemoving(true)}>
                Remove the link
              </Button>
            </div>
          )}
        </div>
      </Section>
    </div>
  );
}
