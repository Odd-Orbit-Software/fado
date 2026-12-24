import { useState } from "react";
import { PageLink } from "../../lib/route.tsx";
import { Button, SelectField, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./Recipes.module.css";

/** A recipe of a story, or a story of a recipe: a line with a link to its page. */
export type LinkedItem = { id: string; to: string; name: string; fact?: string };

/**
 * The stories that a recipe is part of, or the recipes of a story.
 * A member adds one from the list of the family, and removes the link.
 * Each word is the word for one thing of the list: "story" or "recipe".
 */
export function Linked({
  title,
  none,
  word,
  items,
  choices,
  onAdd,
  onRemove,
}: {
  title: string;
  /** The sentence for an empty list. */
  none: string;
  word: "story" | "recipe";
  items: readonly LinkedItem[];
  /** The things of the family that are not in the list. */
  choices: readonly { id: string; label: string }[];
  onAdd(id: string): Promise<void>;
  onRemove(id: string): Promise<void>;
}) {
  const [chosen, setChosen] = useState("");
  const change = useAction();
  const id = `linked-${word}`;

  return (
    <section className={styles.linked} aria-labelledby={id}>
      <h2 className={ui.sectionTitle} id={id}>
        {title}
      </h2>
      {items.length === 0 ? (
        <p className={styles.sectionNote}>{none}</p>
      ) : (
        <ul>
          {items.map((item) => (
            <li key={item.id} className={styles.linkRow}>
              <span>
                <PageLink to={item.to} className={styles.linkedName} mark={false}>
                  {item.name}
                </PageLink>
                {item.fact !== undefined && <span className={styles.linkedFact}>{item.fact}</span>}
              </span>
              <Button
                plain
                aria-label={`Remove the link to “${item.name}”`}
                onClick={() =>
                  void change.run(async () => {
                    await onRemove(item.id);
                    return undefined;
                  })
                }
              >
                Remove the link
              </Button>
            </li>
          ))}
        </ul>
      )}
      {choices.length > 0 && (
        <div className={`${ui.stack} ${styles.linkedAdd}`}>
          <SelectField
            label={`Add a ${word}`}
            value={chosen}
            onChange={(event) => setChosen(event.target.value)}
            aria-describedby={change.problemId}
          >
            <option value="">Choose a {word}</option>
            {choices.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.label}
              </option>
            ))}
          </SelectField>
          {chosen !== "" && (
            <Button
              quiet
              busy={change.busy}
              onClick={() =>
                void change.run(async () => {
                  await onAdd(chosen);
                  setChosen("");
                  return undefined;
                })
              }
            >
              Add the {word}
            </Button>
          )}
        </div>
      )}
      {change.message}
    </section>
  );
}
