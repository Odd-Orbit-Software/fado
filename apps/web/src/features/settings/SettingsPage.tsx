import { familyInitials } from "@app/shared";
import { type FormEvent, useId, useState } from "react";
import type { GedcomFacts } from "../../lib/upload.ts";
import {
  Button,
  ButtonLink,
  Field,
  PageTitle,
  Section,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";

/**
 * The settings of the site: the family name, the crest, a family tree from a different program
 * and the export. Only an admin can use them.
 */
export function SettingsPage({
  isAdmin,
  familyName,
  crestUrl,
  onName,
  onCrest,
  onGedcom,
  checkedGedcom = null,
}: {
  isAdmin: boolean;
  familyName: string;
  crestUrl: string | null;
  onName(name: string): Promise<void>;
  onCrest(picture: File): Promise<void>;
  /** Sends a GEDCOM file. With `check`, the site only says what the file has. */
  onGedcom(file: File, check: boolean): Promise<GedcomFacts>;
  /** For the preview: the page starts with the answer for a file. */
  checkedGedcom?: GedcomFacts | null;
}) {
  const [name, setName] = useState(familyName);
  const nameAction = useAction();
  const crestAction = useAction();
  const fileId = useId();

  if (!isAdmin) {
    return (
      <div className={ui.narrow}>
        <PageTitle>Site settings</PageTitle>
        <p className={ui.lead}>Only an admin of the site can change these settings.</p>
      </div>
    );
  }

  function saveName(event: FormEvent) {
    event.preventDefault();
    void nameAction.run(async () => {
      if (name.trim() === "") {
        throw new Error("Type the name of the family.");
      }
      await onName(name);
      return "The family name is saved.";
    });
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>Site settings</PageTitle>

      <Section title="Family name">
        <form className={ui.stack} onSubmit={saveName} noValidate>
          <Field
            label="The name on the sign-in page and in each email"
            name="family-name"
            autoComplete="off"
            maxLength={100}
            value={name}
            onChange={(event) => setName(event.target.value)}
            problemId={nameAction.problemId}
          />
          {nameAction.message}
          <Button type="submit" busy={nameAction.busy}>
            {nameAction.busy ? "Saving…" : "Save the name"}
          </Button>
        </form>
      </Section>

      <Section title="Crest">
        <div className={ui.stack}>
          <div className={ui.crestNow}>
            {crestUrl !== null ? (
              <img src={crestUrl} alt="The crest of the family" />
            ) : (
              <span className={ui.monogram} aria-hidden="true">
                {familyInitials(familyName)}
              </span>
            )}
            <p className={ui.text}>
              {crestUrl !== null
                ? "This crest shows on the sign-in page and beside the family name."
                : "The family has no crest, so the site shows its initials."}
            </p>
          </div>
          <p className={ui.text}>
            {crestUrl !== null
              ? "The two colours of the site come from the crest."
              : "A crest gives the site its own two colours."}
          </p>
          <p className={ui.text}>
            Use a PNG, JPEG or WebP picture of 5 MB or smaller. A white background becomes clear.
          </p>
          {crestAction.message}
          <div>
            <input
              className={ui.file}
              id={fileId}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              aria-describedby={crestAction.problemId}
              onChange={(event) => {
                const picture = event.target.files?.[0];
                event.target.value = "";
                if (picture !== undefined) {
                  void crestAction.run(async () => {
                    await onCrest(picture);
                    return "The crest is saved.";
                  });
                }
              }}
            />
            <label
              className={`${ui.button} ${ui.quiet}`}
              htmlFor={fileId}
              aria-disabled={crestAction.busy}
            >
              {crestAction.busy
                ? "Saving…"
                : crestUrl !== null
                  ? "Choose another picture"
                  : "Choose a picture"}
            </label>
          </div>
        </div>
      </Section>

      <TreeFile onGedcom={onGedcom} checked={checkedGedcom} />

      <Section title="Removed things">
        <div className={ui.stack}>
          <p className={ui.text}>
            When a member removes an album, a photo, a story or an event, the site keeps it. You can
            put it back or delete it for ever.
          </p>
          <div>
            <ButtonLink to="/settings/removed" quiet>
              See the removed things
            </ButtonLink>
          </div>
        </div>
      </Section>

      <Section title="Export">
        <div className={ui.stack}>
          <p className={ui.text}>
            The export is one ZIP file with all that the family put on the site: the tree, the
            photos, the stories and the events. It also has the email address of each member.
          </p>
          <p className={ui.text}>Keep the file in a safe place. A large family has a large file.</p>
          <div>
            <a className={`${ui.button} ${ui.quiet}`} href="/api/export" download>
              Get the export
            </a>
          </div>
        </div>
      </Section>
    </div>
  );
}

const count = (number: number, one: string, many: string) =>
  `${number.toLocaleString("en-GB")} ${number === 1 ? one : many}`;

/**
 * Adds a family tree from a different program. The member chooses a GEDCOM file.
 * The site first says what the file has. The member then decides.
 */
function TreeFile({
  onGedcom,
  checked,
}: {
  onGedcom(file: File, check: boolean): Promise<GedcomFacts>;
  checked: GedcomFacts | null;
}) {
  const fileId = useId();
  const read = useAction();
  const add = useAction();
  const [file, setFile] = useState<File | null>(null);
  const [facts, setFacts] = useState<GedcomFacts | null>(checked);
  const [added, setAdded] = useState<number | null>(null);

  return (
    <Section title="A family tree from a different program">
      <div className={ui.stack}>
        <p className={ui.text}>
          Most programs and sites for genealogy can save a tree as a GEDCOM file. The site reads the
          names, the births, the deaths, the parents and the couples from such a file.
        </p>
        {added !== null ? (
          <>
            <p className={ui.text}>
              <b>{count(added, "person is", "people are")} on the tree now.</b> To remove them
              again, undo the change in “Newest changes” on the page of the tree.
            </p>
            <div className={ui.actions}>
              <ButtonLink to="/tree" quiet>
                Go to the tree
              </ButtonLink>
            </div>
          </>
        ) : facts !== null ? (
          <>
            <p className={ui.text}>
              <b>
                The file has {count(facts.people, "person", "people")} and{" "}
                {count(facts.couples, "couple", "couples")}.
              </b>
            </p>
            {(facts.onTree ?? 0) > 0 && (
              <p className={ui.text}>
                The tree already has {count(facts.onTree ?? 0, "person", "people")}. The site adds
                the people of the file to them. It does not look for a person who is in the file and
                also on the tree.
              </p>
            )}
            {facts.noName > 0 && (
              <p className={ui.text}>
                {count(facts.noName, "person has", "people have")} no first name in the file. The
                site gives them the first name “Unknown”.
              </p>
            )}
            {facts.isOldSet && (
              <p className={ui.text}>
                The file uses an old set of characters. Letters with accents can be wrong. If the
                program lets you, save the file again as UTF-8.
              </p>
            )}
            {add.message}
            <div className={ui.actions}>
              <Button
                busy={add.busy}
                onClick={() =>
                  void add.run(async () => {
                    if (file !== null) {
                      setAdded((await onGedcom(file, false)).people);
                    }
                    return undefined;
                  })
                }
              >
                {add.busy ? "Adding…" : "Add these people to the tree"}
              </Button>
              <Button
                plain
                onClick={() => {
                  setFacts(null);
                  setFile(null);
                }}
              >
                Do not add them
              </Button>
            </div>
          </>
        ) : (
          <>
            {read.message}
            <div>
              <input
                className={ui.file}
                id={fileId}
                type="file"
                accept=".ged,.gedcom,text/plain,application/octet-stream"
                aria-describedby={read.problemId}
                onChange={(event) => {
                  const chosen = event.target.files?.[0];
                  event.target.value = "";
                  if (chosen !== undefined) {
                    void read.run(async () => {
                      setFacts(await onGedcom(chosen, true));
                      setFile(chosen);
                      return undefined;
                    });
                  }
                }}
              />
              <label
                className={`${ui.button} ${ui.quiet}`}
                htmlFor={fileId}
                aria-disabled={read.busy}
              >
                {read.busy ? "Reading the file…" : "Choose a GEDCOM file"}
              </label>
            </div>
            <p className={ui.note}>
              The site first shows what the file has. Nothing changes until you say so.
            </p>
          </>
        )}
        <p className={ui.text}>
          <a className={ui.plain} href="/api/tree/gedcom" download="family-tree.ged">
            Get the tree of this site as a GEDCOM file
          </a>
        </p>
      </div>
    </Section>
  );
}
