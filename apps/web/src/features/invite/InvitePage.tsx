import { displayNameSchema } from "@app/shared";
import { type FormEvent, useId, useRef, useState } from "react";
import { messageOf } from "../../lib/problem.ts";
import { Inside } from "../rings/Inside.tsx";
import { MessagePage } from "../rings/MessagePage.tsx";
import { RingStage, ringStyles as styles } from "../rings/RingStage.tsx";

export type InvitePageProps = {
  familyName: string;
  crestUrl: string | null;
  /** The facts of the invite. Null when the invite does not work any more. */
  invite: { email: string; invitedByName: string } | null;
  /** Makes the account. A rejection must have a message for the relative. */
  onAccept(name: string): Promise<void>;
  onGoToSignIn(): void;
};

/** The page that an invited relative opens from their email. It makes their account. */
export function InvitePage({
  familyName,
  crestUrl,
  invite,
  onAccept,
  onGoToSignIn,
}: InvitePageProps) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const id = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const typed = displayNameSchema.safeParse(name);
    if (!typed.success) {
      setProblem(name.trim() === "" ? "Type your name." : "Type a shorter name.");
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await onAccept(typed.data);
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  if (invite === null) {
    return (
      <MessagePage
        title={familyName}
        crestUrl={crestUrl}
        heading="This invite does not work"
        text="Ask your relative for a new invite. If you already have an account, sign in."
        action={{ label: "Go to the sign-in page", onClick: onGoToSignIn }}
        below={<Inside />}
      />
    );
  }

  return (
    <RingStage title={familyName} crestUrl={crestUrl} below={<Inside />}>
      {problem !== null ? (
        <p className={styles.problem} id={`${id}-problem`} role="alert">
          {problem}
        </p>
      ) : (
        <p className={`${styles.tagline} ${styles.oneLine}`}>
          <span>
            <strong className={styles.who}>{invite.invitedByName}</strong> invites you in.
          </span>
        </p>
      )}
      <form className={styles.form} onSubmit={submit} noValidate>
        <label className="visually-hidden" htmlFor={`${id}-name`}>
          Your name
        </label>
        <input
          ref={nameRef}
          className={styles.field}
          id={`${id}-name`}
          name="name"
          type="text"
          autoComplete="name"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={100}
          placeholder="Your name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          aria-invalid={problem !== null}
          aria-describedby={problem !== null ? `${id}-problem` : undefined}
        />
        <button className={styles.send} type="submit" aria-disabled={busy}>
          {busy ? "One moment…" : "Come in"}
        </button>
      </form>
      <p className={styles.note}>
        Your account uses <span className={styles.address}>{invite.email}</span>.
      </p>
    </RingStage>
  );
}
