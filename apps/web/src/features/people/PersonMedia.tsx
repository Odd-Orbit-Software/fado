import { useId, useState } from "react";
import { Button, Field, Section, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./People.module.css";

/** One file of a person, as the page shows it. */
export type PersonFileView = {
  id: string;
  name: string;
  mime: string;
  /** The size in bytes. */
  size: number;
  createdAt: string | Date;
  addedByName: string | null;
  url: string;
};

/** What the page of a person asks the site to do with the picture and the files. */
export type MediaActions = {
  setPicture(picture: File): Promise<void>;
  removePicture(): Promise<void>;
  addFile(name: string, file: File): Promise<void>;
  removeFile(fileId: string): Promise<void>;
};

/** The size of a file in words: "340 KB" or "1.2 MB". */
export function sizeWords(bytes: number) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  const size = bytes / (1024 * 1024);
  return `${size < 10 ? size.toFixed(1) : Math.round(size)} MB`;
}

/** A name for a file, from the name that the file has on the phone or the computer. */
export const nameFromFile = (fileName: string) =>
  fileName
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

/** The picture of a person: a small print beside the name. A touch opens the full picture. */
export function Portrait({ url, name }: { url: string; name: string }) {
  return (
    <a className={styles.portrait} href={url} target="_blank" rel="noopener">
      <img src={url} alt={`${name}. Open the picture.`} />
    </a>
  );
}

/** The buttons that add, change and remove the picture of a person. */
export function PictureActions({
  hasPicture,
  onSet,
  onRemove,
}: {
  hasPicture: boolean;
  onSet(picture: File): Promise<void>;
  onRemove(): Promise<void>;
}) {
  const id = useId();
  const action = useAction();
  return (
    <>
      <div>
        <input
          className={ui.file}
          id={id}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/tiff,image/avif,image/heic,image/heif,.heic,.heif"
          aria-describedby={action.problemId}
          onChange={(event) => {
            const picture = event.target.files?.[0];
            event.target.value = "";
            if (picture !== undefined) {
              void action.run(async () => {
                await onSet(picture);
                return "The picture is saved.";
              });
            }
          }}
        />
        <label className={`${ui.button} ${ui.quiet}`} htmlFor={id} aria-disabled={action.busy}>
          {action.busy ? "Saving…" : hasPicture ? "Change the picture" : "Add a picture"}
        </label>
      </div>
      {hasPicture && (
        <Button
          plain
          onClick={() =>
            void action.run(async () => {
              await onRemove();
              return "The picture is removed. You can undo this on the tree page.";
            })
          }
        >
          Remove the picture
        </Button>
      )}
      <div className={styles.fullLine}>{action.message}</div>
    </>
  );
}

// The spaces of the date do not break, so the year never stands alone on a line.
const dayWords = (date: string | Date) =>
  new Date(date)
    .toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    .replaceAll(" ", "\u00a0");

/** The files of a person: certificates, letters and other papers. */
export function FilesSection({
  first,
  files,
  onAdd,
  onRemove,
}: {
  /** The first name of the person. */
  first: string;
  /** Null while the site gets the files. */
  files: readonly PersonFileView[] | null;
  onAdd(name: string, file: File): Promise<void>;
  onRemove(fileId: string): Promise<void>;
}) {
  const id = useId();
  const [chosen, setChosen] = useState<File | null>(null);
  const [name, setName] = useState("");
  const add = useAction();
  const remove = useAction();

  return (
    <Section title="Files">
      {files === null ? (
        <p className={ui.note}>One moment.</p>
      ) : files.length === 0 ? (
        <p className={ui.text}>
          No files yet. Add a certificate, a letter or another paper of {first}.
        </p>
      ) : (
        <ul>
          {files.map((file) => (
            <li className={styles.file} key={file.id}>
              <span className={styles.fileWords}>
                <a href={file.url} target="_blank" rel="noopener">
                  {file.name}
                </a>
                <span>
                  {file.mime === "application/pdf" ? "PDF document" : "Picture"},{" "}
                  {sizeWords(file.size)}. {file.addedByName ?? "A member"} added it on{" "}
                  {dayWords(file.createdAt)}.
                </span>
              </span>
              <Button
                plain
                aria-label={`Remove the file ${file.name}`}
                onClick={() =>
                  void remove.run(async () => {
                    await onRemove(file.id);
                    return "The file is removed. You can undo this on the tree page.";
                  })
                }
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      {remove.message}

      <form
        className={`${ui.stack} ${styles.afterList}`}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (chosen === null) {
            return;
          }
          void add.run(async () => {
            if (name.trim() === "") {
              throw new Error("Give the file a name.");
            }
            await onAdd(name.trim(), chosen);
            setChosen(null);
            setName("");
            return "The file is saved.";
          });
        }}
      >
        <div hidden={chosen !== null}>
          <input
            className={ui.file}
            id={id}
            type="file"
            accept="application/pdf,image/png,image/jpeg,image/webp,image/gif,image/tiff,image/avif,image/heic,image/heif,.heic,.heif"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file !== undefined) {
                setChosen(file);
                setName(nameFromFile(file.name));
              }
            }}
          />
          <label className={`${ui.button} ${ui.quiet}`} htmlFor={id}>
            Add a file
          </label>
        </div>
        {chosen !== null && (
          <Field
            label="Name of the file"
            hint={`For example “Birth certificate”. You chose ${chosen.name}.`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            autoComplete="off"
            maxLength={120}
            aria-describedby={add.problemId}
            autoFocus
          />
        )}
        {add.message}
        {chosen !== null && (
          <div className={ui.actions}>
            <Button type="submit" busy={add.busy}>
              Save the file
            </Button>
            <Button plain onClick={() => setChosen(null)}>
              Do not add it
            </Button>
          </div>
        )}
      </form>
    </Section>
  );
}
