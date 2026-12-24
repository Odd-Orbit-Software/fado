import { emailSchema, LOGIN_LINK_MINUTES } from "@app/shared";
import { type FormEvent, useId, useRef, useState } from "react";
import { messageOf } from "../../lib/problem.ts";
import { Inside } from "../rings/Inside.tsx";
import { RingStage, ringStyles as styles } from "../rings/RingStage.tsx";

export type LoginPageProps = {
  /** The name as the family wrote it, for example "The McKinney Family". */
  familyName: string;
  /** The address of the crest image. Null when the family has no crest. */
  crestUrl: string | null;
  /** Asks the server for a login link. A rejection must have a message for the relative. */
  onRequestLink(email: string): Promise<void>;
  /** Logs in with a password. A rejection must have a message for the relative. */
  onPassword(email: string, password: string): Promise<void>;
  /** A message to show when the page opens, for example about a link that is too old. */
  notice?: string | undefined;
  /** The state in which the page opens. Previews and tests use it. */
  initial?: { mode?: Mode; sentTo?: string } | undefined;
};

type Mode = "link" | "password";

/** The page that a relative sees before they log in. It is the only page that a stranger can open. */
export function LoginPage({
  familyName,
  crestUrl,
  onRequestLink,
  onPassword,
  notice,
  initial,
}: LoginPageProps) {
  const [mode, setMode] = useState<Mode>(initial?.mode ?? "link");
  const [email, setEmail] = useState(initial?.sentTo ?? "");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(notice ?? null);
  const [sentTo, setSentTo] = useState<string | null>(initial?.sentTo ?? null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const id = useId();

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const address = emailSchema.safeParse(email);
    if (!address.success) {
      setProblem("Type your email address.");
      emailRef.current?.focus();
      return;
    }
    if (mode === "password" && password === "") {
      setProblem("Type your password.");
      passwordRef.current?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      if (mode === "password") {
        await onPassword(address.data, password);
      } else {
        await onRequestLink(address.data);
        setSentTo(address.data);
      }
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  function changeMode(next: Mode) {
    setMode(next);
    setProblem(null);
    setPassword("");
  }

  return (
    <RingStage
      title={familyName}
      crestUrl={crestUrl}
      compact={mode === "password" && sentTo === null}
      below={<Inside />}
    >
      {sentTo !== null ? (
        <section className={styles.sent} aria-labelledby={`${id}-sent`} aria-live="polite">
          <h2 className={styles.sentHeading} id={`${id}-sent`}>
            Check your email
          </h2>
          <p className={styles.sentText}>
            A sign-in link is on its way to <strong className={styles.address}>{sentTo}</strong>, if
            that address is on the family's list. The link works for {LOGIN_LINK_MINUTES} minutes.
          </p>
          <button className={styles.textButton} type="button" onClick={() => setSentTo(null)}>
            Use a different address
          </button>
        </section>
      ) : (
        <>
          {/* One place for the line about the site and for a problem, so nothing moves. */}
          {problem !== null ? (
            <p className={styles.problem} id={`${id}-problem`} role="alert">
              {problem}
            </p>
          ) : mode === "link" ? (
            <p className={styles.tagline}>
              {/* The line break is part of the design. It is the same on each screen. */}
              Our photos, our tree and our stories,
              <br />
              in one private place.
            </p>
          ) : (
            <p className={styles.prompt}>Sign in with your password.</p>
          )}

          <form className={styles.form} onSubmit={submit} noValidate>
            <label className="visually-hidden" htmlFor={`${id}-email`}>
              Your email
            </label>
            <input
              ref={emailRef}
              className={styles.field}
              id={`${id}-email`}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="Your email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              aria-invalid={problem !== null}
              aria-describedby={problem !== null ? `${id}-problem` : undefined}
            />
            {mode === "password" && (
              <>
                <label className="visually-hidden" htmlFor={`${id}-password`}>
                  Your password
                </label>
                <input
                  ref={passwordRef}
                  className={styles.field}
                  id={`${id}-password`}
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  aria-describedby={problem !== null ? `${id}-problem` : undefined}
                />
              </>
            )}
            <button className={styles.send} type="submit" aria-disabled={busy}>
              {mode === "password"
                ? busy
                  ? "Signing in…"
                  : "Sign in"
                : busy
                  ? "Sending…"
                  : "Send my sign-in link"}
            </button>
          </form>
          {mode === "link" && (
            <p className={styles.note}>Private. Only family members can come in.</p>
          )}
          <button
            className={styles.textButton}
            type="button"
            onClick={() => changeMode(mode === "link" ? "password" : "link")}
          >
            {mode === "link" ? "Use a password instead" : "Send me a link instead"}
          </button>
        </>
      )}
    </RingStage>
  );
}
