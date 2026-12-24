import { type FormEvent, useState } from "react";
import { DateFields, toDate, toParts } from "../../ui/DateFields.tsx";
import {
  Button,
  ButtonLink,
  Field,
  PageTitle,
  Section,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import type { AlbumFields, AlbumView } from "./words.ts";

/** The form that makes an album or changes the name and the date of an album. */
export function AlbumForm({
  album,
  backTo,
  onSave,
  onRemove,
  onRestore,
}: {
  /** The album to change. Null for a new album. */
  album: AlbumView | null;
  backTo: string;
  onSave(fields: AlbumFields): Promise<void>;
  onRemove?: (() => Promise<void>) | undefined;
  onRestore?: (() => Promise<void>) | undefined;
}) {
  const [name, setName] = useState(album?.name ?? "");
  const [when, setWhen] = useState(toParts(album?.date ?? null));
  const [step, setStep] = useState<"form" | "sure" | "removed">("form");
  const save = useAction();
  const remove = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    void save.run(async () => {
      if (name.trim() === "") {
        throw new Error("Give the album a name.");
      }
      await onSave({ name: name.trim(), date: toDate(when, "photos") });
      return undefined;
    });
  }

  if (step === "removed" && album !== null) {
    return (
      <div className={ui.narrow}>
        <PageTitle>The album is removed</PageTitle>
        <p className={ui.pageText}>
          “{album.name}” is not in the list of albums now. You can put it back from this page.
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
              Put the album back
            </Button>
            <ButtonLink to="/photos" plain>
              Go to the albums
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>{album === null ? "Make an album" : "Change the album"}</PageTitle>
      <p className={ui.pageText}>
        {album === null
          ? "Give the album a name. Then you can add photos."
          : "Change the name or the date, then save."}
      </p>

      <form className={ui.stack} onSubmit={submit} noValidate style={{ marginTop: "1.75rem" }}>
        <Field
          label="Name of the album"
          hint="For example “Summer in Dingle” or “Peg’s 90th birthday”."
          value={name}
          onChange={(event) => setName(event.target.value)}
          maxLength={120}
          autoComplete="off"
          aria-describedby={save.problemId}
        />
        <DateFields
          legend="When are the photos from?"
          hint="You can leave this empty. The year alone is enough."
          value={when}
          onChange={setWhen}
        />
        {save.message}
        <div className={ui.actions}>
          <Button type="submit" busy={save.busy}>
            {album === null ? "Make the album" : "Save the changes"}
          </Button>
          <ButtonLink to={backTo} plain>
            Go back, change nothing
          </ButtonLink>
        </div>
      </form>

      {album !== null && onRemove !== undefined && (
        <Section title="Remove the album">
          <div className={ui.stack}>
            <p className={ui.text}>
              This removes the album and its{" "}
              {album.photos.length === 1 ? "photo" : `${album.photos.length} photos`} from the site.
              {album.share !== null && " The link for guests stops."}
            </p>
            {remove.message}
            {step === "sure" ? (
              <div className={ui.actions}>
                <Button
                  busy={remove.busy}
                  onClick={() =>
                    void remove.run(async () => {
                      await onRemove();
                      setStep("removed");
                      return undefined;
                    })
                  }
                >
                  Yes, remove the album
                </Button>
                <Button plain onClick={() => setStep("form")}>
                  Keep the album
                </Button>
              </div>
            ) : (
              <Button quiet onClick={() => setStep("sure")}>
                Remove the album
              </Button>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
