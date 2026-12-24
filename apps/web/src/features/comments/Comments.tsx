import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { Button, Initials, TextArea, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import { memberInitials } from "../shell/Shell.tsx";
import { dayWords } from "../stories/words.ts";
import styles from "./Comments.module.css";

/** A comment of a member on a photo, on a story or on a recipe. */
export type CommentView = {
  id: string;
  body: string;
  /** Null when the account does not exist any more. */
  byName: string | null;
  createdAt: string | Date;
  /** True for the member who wrote the comment, and for an admin. */
  canRemove: boolean;
};

/** The photo, the story or the recipe that comments are on. */
export type CommentHome = { photoId: string } | { storyId: string } | { recipeId: string };

/** What the comments of one photo, one story or one recipe ask the site to do. */
export type CommentActions = {
  list(): Promise<CommentView[]>;
  add(body: string): Promise<void>;
  remove(id: string): Promise<void>;
};

const MAX = 2000;

function OneComment({ comment, onRemove }: { comment: CommentView; onRemove(): Promise<void> }) {
  const action = useAction();
  const name = comment.byName ?? "A member";
  return (
    <li className={styles.comment}>
      <Initials>{memberInitials(name)}</Initials>
      <div className={styles.words}>
        <div className={styles.top}>
          <p className={styles.by}>
            <b>{name}</b> <span>{dayWords(comment.createdAt)}</span>
          </p>
          {comment.canRemove && (
            <Button
              plain
              busy={action.busy}
              aria-label={`Remove the comment of ${name} from ${dayWords(comment.createdAt)}`}
              onClick={() =>
                void action.run(async () => {
                  await onRemove();
                  return undefined;
                })
              }
            >
              Remove
            </Button>
          )}
        </div>
        <p className={styles.body}>{comment.body}</p>
        {action.message}
      </div>
    </li>
  );
}

/**
 * The comments of the members on one photo, one story or one recipe, and the form for a new comment.
 * `about` is the word for the thing: "photo", "story" or "recipe".
 */
export function Comments({
  about,
  actions,
}: {
  about: "photo" | "story" | "recipe";
  actions: CommentActions;
}) {
  const [comments, setComments] = useState<CommentView[] | null>(null);
  const [body, setBody] = useState("");
  const add = useAction();
  // The page gives new functions each time it draws. The comments load one time, and after a change.
  const now = useRef(actions);
  now.current = actions;
  const load = useCallback(
    () =>
      now.current.list().then(setComments, () => {
        // The page works with no comments. The member sees them after the next visit.
        setComments((shown) => shown ?? []);
      }),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);

  function submit(event: FormEvent) {
    event.preventDefault();
    void add.run(async () => {
      const text = body.trim();
      if (text === "") {
        throw new Error("Type a comment.");
      }
      if (text.length > MAX) {
        throw new Error(`A comment can have ${MAX.toLocaleString("en-GB")} characters at most.`);
      }
      await actions.add(text);
      setBody("");
      await load();
      return undefined;
    });
  }

  return (
    <section className={styles.comments} aria-labelledby={`comments-${about}`}>
      <h2 className={ui.sectionTitle} id={`comments-${about}`}>
        Comments
      </h2>
      {comments !== null && comments.length === 0 && (
        <p className={styles.none}>
          Nobody wrote a comment yet. Say what you know or remember about this {about}.
        </p>
      )}
      {comments !== null && comments.length > 0 && (
        <ul className={styles.list}>
          {comments.map((comment) => (
            <OneComment
              key={comment.id}
              comment={comment}
              onRemove={async () => {
                await actions.remove(comment.id);
                await load();
              }}
            />
          ))}
        </ul>
      )}
      <form className={`${ui.stack} ${styles.form}`} onSubmit={submit} noValidate>
        <TextArea
          label="Add a comment"
          name="comment"
          rows={3}
          className={styles.area}
          maxLength={MAX}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          aria-describedby={add.problemId}
        />
        {add.message}
        <Button type="submit" quiet busy={add.busy}>
          {add.busy ? "Adding…" : "Add the comment"}
        </Button>
      </form>
    </section>
  );
}
