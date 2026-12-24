import { familyInitials } from "@app/shared";
import { type FormEvent, useId, useState } from "react";
import { Button, Field, PageTitle, Section, uiStyles as ui, useAction } from "../../ui/ui.tsx";

/** The settings of the site: the family name and the crest. Only an admin can change them. */
export function SettingsPage({
  isAdmin,
  familyName,
  crestUrl,
  onName,
  onCrest,
}: {
  isAdmin: boolean;
  familyName: string;
  crestUrl: string | null;
  onName(name: string): Promise<void>;
  onCrest(picture: File): Promise<void>;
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
    </div>
  );
}
