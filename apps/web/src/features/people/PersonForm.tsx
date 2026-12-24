import {
  displayName,
  type ParentKind,
  type PartnershipKind,
  type PersonFields,
  personFieldsSchema,
  type RelationTo,
  type TreePerson,
} from "@app/shared";
import { type FormEvent, useState } from "react";
import { DateFields, toDate, toParts } from "../../ui/DateFields.tsx";
import {
  Button,
  ButtonLink,
  Check,
  Field,
  PageTitle,
  Section,
  SelectField,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import { type CoupleFacts, coupleWords } from "./CouplePage.tsx";
import { firstName, lifeYears } from "./words.ts";

export type PersonFormJob =
  /** `me` are the names of the member, when the member adds their own entry. */
  | { do: "add"; me?: { givenName: string; familyName: string } }
  /** `partners` are the partners of `of`: one of them can be the other parent of a new child. */
  | {
      do: "addTo";
      as: RelationTo["as"];
      of: TreePerson;
      partners: TreePerson[];
      /** The people on the tree who can be this relative. */
      others?: TreePerson[];
    }
  /**
   * `others` are the other people on the tree: one of them can be a second entry of the person.
   * `couples` are the partners of the person, with the facts of each couple.
   */
  | {
      do: "change";
      person: TreePerson;
      others?: TreePerson[];
      couples?: { partner: TreePerson; facts: CoupleFacts }[];
    };

/** The name of a person in a list, with the years of the life. */
const optionWords = (person: TreePerson) =>
  [displayName(person), lifeYears(person)].filter(Boolean).join(", ");

const emptyToNull = (text: string) => (text.trim() === "" ? null : text.trim());

/**
 * The form for the facts of one person. It adds a person, adds a relative of a person,
 * or changes a person who is on the tree.
 */
export function PersonForm({
  job,
  backTo,
  onSave,
  onLink,
  onMerge,
  onRemove,
}: {
  job: PersonFormJob;
  /** The page that the member goes back to. */
  backTo: string;
  onSave(fields: PersonFields, relation: RelationTo | undefined): Promise<void>;
  /** Joins a person who is on the tree to the person of the form. */
  onLink?: ((personId: string, relation: RelationTo) => Promise<void>) | undefined;
  /** Joins a second entry of the person to this entry. */
  onMerge?: ((otherId: string) => Promise<void>) | undefined;
  /** Only for a person who is on the tree. */
  onRemove?: (() => Promise<void>) | undefined;
}) {
  const before = job.do === "change" ? job.person : null;
  const me = job.do === "add" ? job.me : undefined;
  const [givenName, setGivenName] = useState(before?.givenName ?? me?.givenName ?? "");
  const [familyName, setFamilyName] = useState(before?.familyName ?? me?.familyName ?? "");
  const [birthFamilyName, setBirthFamilyName] = useState(before?.birthFamilyName ?? "");
  const [knownAs, setKnownAs] = useState(before?.knownAs ?? "");
  const [sex, setSex] = useState<string>(before?.sex ?? "");
  const [born, setBorn] = useState(toParts(before?.birthDate ?? null));
  const [birthPlace, setBirthPlace] = useState(before?.birthPlace ?? "");
  const [hasDied, setHasDied] = useState(before !== null && !before.isLiving);
  const [died, setDied] = useState(toParts(before?.deathDate ?? null));
  const [deathPlace, setDeathPlace] = useState(before?.deathPlace ?? "");
  const [parentKind, setParentKind] = useState<ParentKind>("birth");
  const [coupleKind, setCoupleKind] = useState<PartnershipKind>("married");
  const partners = job.do === "addTo" ? job.partners : [];
  const [otherParent, setOtherParent] = useState(
    partners.length === 1 ? (partners[0]?.id ?? "") : "",
  );
  const [isRemoving, setIsRemoving] = useState(false);
  const [linkId, setLinkId] = useState("");
  const [otherEntry, setOtherEntry] = useState("");
  const [isJoining, setIsJoining] = useState(false);
  const save = useAction();
  const remove = useAction();
  const join = useAction();
  const others = job.do === "add" ? [] : (job.others ?? []);
  const linked = others.find((one) => one.id === linkId);
  const second = others.find((one) => one.id === otherEntry);

  const ofName = job.do === "addTo" ? firstName(job.of) : "";
  const title =
    job.do === "add"
      ? me !== undefined
        ? "Add yourself to the tree"
        : "Add a person"
      : job.do === "change"
        ? `Change the facts of ${firstName(job.person)}`
        : `Add a ${job.as} of ${ofName}`;

  /** How the new person or the chosen person is a relative of the person of the form. */
  function relationNow(): RelationTo | undefined {
    if (job.do !== "addTo") {
      return undefined;
    }
    return job.as === "partner"
      ? { as: "partner", of: job.of.id, kind: coupleKind }
      : job.as === "parent"
        ? { as: "parent", of: job.of.id, kind: parentKind }
        : {
            as: "child",
            of: job.of.id,
            kind: parentKind,
            ...(otherParent !== "" && otherParent !== linkId ? { otherParent } : {}),
          };
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save.run(async () => {
      const relation = relationNow();
      if (linked !== undefined && relation !== undefined && onLink !== undefined) {
        await onLink(linked.id, relation);
        return undefined;
      }
      if (givenName.trim() === "") {
        throw new Error("Type a first name.");
      }
      const fields = personFieldsSchema.safeParse({
        givenName,
        familyName: emptyToNull(familyName),
        birthFamilyName: emptyToNull(birthFamilyName),
        knownAs: emptyToNull(knownAs),
        sex: sex === "" ? null : sex,
        birthDate: toDate(born, "birth"),
        birthPlace: emptyToNull(birthPlace),
        deathDate: hasDied ? toDate(died, "death") : null,
        deathPlace: hasDied ? emptyToNull(deathPlace) : null,
        isLiving: !hasDied,
      });
      if (!fields.success) {
        throw new Error(fields.error.issues[0]?.message ?? "Check what you typed, then try again.");
      }
      const { birthDate, deathDate } = fields.data;
      if (
        birthDate !== null &&
        deathDate !== null &&
        deathDate.slice(0, 4) < birthDate.slice(0, 4)
      ) {
        throw new Error(
          "The year of the death is before the year of the birth. Check the two dates.",
        );
      }
      await onSave(fields.data, relation);
      return undefined;
    });
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>{title}</PageTitle>
      <p className={ui.pageText}>
        {job.do === "change"
          ? "Change what is not correct, then save."
          : linked !== undefined
            ? `${firstName(linked)} is on the tree. The site only adds the link to ${ofName}.`
            : me !== undefined
              ? "Only your first name is necessary. You can add the other facts later. The tree then knows that this person is you."
              : "Only the first name is necessary. You can add the other facts later."}
      </p>

      <form className={ui.stack} onSubmit={submit} noValidate style={{ marginTop: "1.75rem" }}>
        {job.do === "addTo" && onLink !== undefined && others.length > 0 && (
          <SelectField
            label={`Is the ${job.as} on the tree already?`}
            value={linkId}
            onChange={(event) => setLinkId(event.target.value)}
            aria-describedby={save.problemId}
          >
            <option value="">No, add a new person</option>
            {others.map((person) => (
              <option key={person.id} value={person.id}>
                {optionWords(person)}
              </option>
            ))}
          </SelectField>
        )}
        {linked === undefined && (
          <>
            <Field
              label="First name"
              value={givenName}
              onChange={(event) => setGivenName(event.target.value)}
              autoComplete="off"
              aria-describedby={save.problemId}
            />
            <Field
              label="Family name"
              value={familyName}
              onChange={(event) => setFamilyName(event.target.value)}
              autoComplete="off"
            />
            <Field
              label="Family name at birth"
              hint="Only if the family name changed later."
              value={birthFamilyName}
              onChange={(event) => setBirthFamilyName(event.target.value)}
              autoComplete="off"
            />
            <Field
              label="The name that the family uses"
              hint="For example “Nana Kit”. The site shows this name in place of the full name."
              value={knownAs}
              onChange={(event) => setKnownAs(event.target.value)}
              autoComplete="off"
            />
            <SelectField
              label="Sex"
              hint="The site uses this for words such as “grandmother”."
              value={sex}
              onChange={(event) => setSex(event.target.value)}
            >
              <option value="">Not known</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </SelectField>

            <DateFields legend="Date of birth" value={born} onChange={setBorn} />
            <Field
              label="Place of birth"
              value={birthPlace}
              onChange={(event) => setBirthPlace(event.target.value)}
              autoComplete="off"
            />

            {me === undefined && (
              <Check
                label="This person died"
                checked={hasDied}
                onChange={(event) => setHasDied(event.target.checked)}
              />
            )}
            {hasDied && (
              <>
                <DateFields legend="Date of death" value={died} onChange={setDied} />
                <Field
                  label="Place of death"
                  value={deathPlace}
                  onChange={(event) => setDeathPlace(event.target.value)}
                  autoComplete="off"
                />
              </>
            )}
          </>
        )}

        {job.do === "addTo" && job.as === "partner" && (
          <SelectField
            label={`How are they together`}
            value={coupleKind}
            onChange={(event) => setCoupleKind(event.target.value as PartnershipKind)}
          >
            <option value="married">Married</option>
            <option value="partners">Partners, not married</option>
          </SelectField>
        )}
        {job.do === "addTo" && job.as === "child" && partners.length > 0 && (
          <SelectField
            label="The other parent"
            value={otherParent}
            onChange={(event) => setOtherParent(event.target.value)}
          >
            {partners
              .filter((partner) => partner.id !== linkId)
              .map((partner) => (
                <option key={partner.id} value={partner.id}>
                  {displayName(partner)}
                </option>
              ))}
            <option value="">Not on the tree</option>
          </SelectField>
        )}
        {job.do === "addTo" && job.as !== "partner" && (
          <SelectField
            label="Kind of parent"
            hint={
              job.as === "parent"
                ? `How ${linked === undefined ? "the new person" : firstName(linked)} is a parent of ${ofName}.`
                : `How ${ofName} is a parent of ${linked === undefined ? "the new person" : firstName(linked)}.`
            }
            value={parentKind}
            onChange={(event) => setParentKind(event.target.value as ParentKind)}
          >
            <option value="birth">Parent by birth</option>
            <option value="adoptive">Adoptive parent</option>
            <option value="step">Step-parent</option>
            <option value="foster">Foster parent</option>
          </SelectField>
        )}

        {save.message}
        <div className={ui.actions}>
          <Button type="submit" busy={save.busy}>
            {job.do === "change"
              ? "Save the changes"
              : linked !== undefined && job.do === "addTo"
                ? `Make ${firstName(linked)} a ${job.as} of ${ofName}`
                : "Add to the tree"}
          </Button>
          <ButtonLink to={backTo} plain>
            Go back, change nothing
          </ButtonLink>
        </div>
      </form>

      {job.do === "change" && (job.couples ?? []).length > 0 && (
        <Section title={(job.couples ?? []).length === 1 ? "Partner" : "Partners"}>
          <ul className={ui.rows}>
            {(job.couples ?? []).map(({ partner, facts }) => (
              <li key={partner.id}>
                <span className={ui.rowText}>
                  <b>{displayName(partner)}</b>
                  <span>{coupleWords(facts)}.</span>
                </span>
                <ButtonLink
                  to={`/person/${job.person.id}/couple/${partner.id}`}
                  plain
                  aria-label={`Change the facts of ${firstName(job.person)} and ${firstName(partner)} as a couple`}
                >
                  Change
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {job.do === "change" && onMerge !== undefined && others.length > 0 && (
        <Section title="On the tree two times">
          <div className={ui.stack}>
            <p className={ui.text}>
              Is {firstName(job.person)} on the tree two times? Choose the second entry. The site
              moves the family, the files, the photos and the stories of the second entry to this
              entry. Then it removes the second entry.
            </p>
            <SelectField
              label={`The second entry of ${firstName(job.person)}`}
              value={otherEntry}
              onChange={(event) => {
                setOtherEntry(event.target.value);
                setIsJoining(false);
              }}
              aria-describedby={join.problemId}
            >
              <option value="">Choose a person</option>
              {others.map((person) => (
                <option key={person.id} value={person.id}>
                  {optionWords(person)}
                </option>
              ))}
            </SelectField>
            {join.message}
            {second !== undefined &&
              (isJoining ? (
                <>
                  <p className={ui.text}>
                    The entry “{optionWords(second)}” goes off the tree. You can undo this in the
                    list of changes on the tree page.
                  </p>
                  <div className={ui.actions}>
                    <Button
                      busy={join.busy}
                      onClick={() =>
                        void join.run(async () => {
                          await onMerge(second.id);
                          return undefined;
                        })
                      }
                    >
                      Yes, join the two entries
                    </Button>
                    <Button plain onClick={() => setIsJoining(false)}>
                      Keep the two entries
                    </Button>
                  </div>
                </>
              ) : (
                <Button quiet onClick={() => setIsJoining(true)}>
                  Join the two entries
                </Button>
              ))}
          </div>
        </Section>
      )}

      {job.do === "change" && onRemove !== undefined && (
        <Section title="Remove from the tree">
          <div className={ui.stack}>
            <p className={ui.text}>
              This removes {firstName(job.person)} and the links from {firstName(job.person)} to the
              family. You can undo it in the list of changes on the tree page.
            </p>
            {remove.message}
            {isRemoving ? (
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
                  Yes, remove {firstName(job.person)}
                </Button>
                <Button plain onClick={() => setIsRemoving(false)}>
                  Keep {firstName(job.person)}
                </Button>
              </div>
            ) : (
              <Button quiet onClick={() => setIsRemoving(true)}>
                Remove {firstName(job.person)}
              </Button>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
