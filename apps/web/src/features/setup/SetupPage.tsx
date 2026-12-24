import { displayNameSchema, emailSchema, PRODUCT_NAME } from "@app/shared";
import { type FormEvent, useId, useRef, useState } from "react";
import { messageOf } from "../../lib/problem.ts";
import { RingStage, ringStyles as styles } from "../rings/RingStage.tsx";

export type SetupStep = "site" | "account" | "crest";

export type SetupPageProps = {
  /** Makes the family and the first account. A rejection must have a message for the person. */
  onComplete(values: { familyName: string; name: string; email: string }): Promise<void>;
  /** Saves the crest and gives its address. A rejection must have a message for the person. */
  onCrest(picture: File): Promise<string>;
  /** Opens the site when the setup is done. */
  onDone(): void;
  /** The state in which the page opens. Previews and tests use it. */
  initial?: { step?: SetupStep; familyName?: string; crestUrl?: string } | undefined;
};

/**
 * The first page of a new install. The person who installed the site names it,
 * makes their own account, and can add the family crest.
 */
export function SetupPage({ onComplete, onCrest, onDone, initial }: SetupPageProps) {
  const [step, setStep] = useState<SetupStep>(initial?.step ?? "site");
  const [familyName, setFamilyName] = useState(initial?.familyName ?? "");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [crestUrl, setCrestUrl] = useState<string | null>(initial?.crestUrl ?? null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const familyRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const pictureRef = useRef<HTMLInputElement>(null);
  const id = useId();

  // The name at the heart of the page changes while the person types it.
  const title = familyName.trim() === "" ? PRODUCT_NAME : familyName.trim();

  function goToAccount(event: FormEvent) {
    event.preventDefault();
    if (!displayNameSchema.safeParse(familyName).success) {
      setProblem(
        familyName.trim() === "" ? "Type the name of your family." : "Type a shorter name.",
      );
      familyRef.current?.focus();
      return;
    }
    setProblem(null);
    setStep("account");
  }

  async function finish(event: FormEvent) {
    event.preventDefault();
    if (busy) {
      return;
    }
    const typedName = displayNameSchema.safeParse(name);
    if (!typedName.success) {
      setProblem(name.trim() === "" ? "Type your name." : "Type a shorter name.");
      nameRef.current?.focus();
      return;
    }
    const address = emailSchema.safeParse(email);
    if (!address.success) {
      setProblem("Type your email address.");
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await onComplete({
        familyName: familyName.trim(),
        name: typedName.data,
        email: address.data,
      });
      setStep("crest");
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  async function addCrest(picture: File | undefined) {
    if (picture === undefined || busy) {
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      setCrestUrl(await onCrest(picture));
    } catch (error) {
      setProblem(messageOf(error));
    } finally {
      setBusy(false);
    }
  }

  if (step === "crest") {
    return (
      <RingStage title={title} crestUrl={crestUrl}>
        <section className={styles.sent} aria-labelledby={`${id}-crest`} aria-live="polite">
          <h2 className={styles.sentHeading} id={`${id}-crest`}>
            {crestUrl === null ? "Add your crest" : "That is your crest"}
          </h2>
          {problem !== null ? (
            <p className={`${styles.sentText} ${styles.strong}`} role="alert">
              {problem}
            </p>
          ) : (
            <p className={styles.sentText}>
              {crestUrl === null
                ? "A crest or a picture for the heart of the rings. You can also add it later."
                : "It is at the heart of the rings, and each relative sees it when they sign in."}
            </p>
          )}
          <input
            ref={pictureRef}
            className="visually-hidden"
            type="file"
            accept="image/png,image/jpeg,image/webp"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              void addCrest(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
          {crestUrl === null ? (
            <button
              className={`${styles.send} ${styles.action}`}
              type="button"
              aria-disabled={busy}
              onClick={() => pictureRef.current?.click()}
            >
              {busy ? "Adding…" : "Choose a picture"}
            </button>
          ) : (
            <button className={`${styles.send} ${styles.action}`} type="button" onClick={onDone}>
              Go to the site
            </button>
          )}
          <button
            className={styles.textButton}
            type="button"
            onClick={crestUrl === null ? onDone : () => pictureRef.current?.click()}
          >
            {crestUrl === null ? "Skip for now" : "Choose a different picture"}
          </button>
        </section>
      </RingStage>
    );
  }

  if (step === "account") {
    return (
      <RingStage title={title} crestUrl={null} compact>
        {problem !== null ? (
          <p className={styles.problem} id={`${id}-problem`} role="alert">
            {problem}
          </p>
        ) : (
          <p className={styles.prompt}>Now make your own account.</p>
        )}
        <form className={styles.form} onSubmit={finish} noValidate>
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
            aria-describedby={problem !== null ? `${id}-problem` : undefined}
          />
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
            aria-describedby={problem !== null ? `${id}-problem` : undefined}
          />
          <button className={styles.send} type="submit" aria-disabled={busy}>
            {busy ? "One moment…" : "Finish setup"}
          </button>
        </form>
        <button
          className={styles.textButton}
          type="button"
          onClick={() => {
            setProblem(null);
            setStep("site");
          }}
        >
          Back
        </button>
      </RingStage>
    );
  }

  return (
    <RingStage title={title} crestUrl={null}>
      {problem !== null ? (
        <p className={styles.problem} id={`${id}-problem`} role="alert">
          {problem}
        </p>
      ) : (
        <p className={styles.tagline}>
          First, give this site
          <br />
          the name of your family.
        </p>
      )}
      <form className={styles.form} onSubmit={goToAccount} noValidate>
        <label className="visually-hidden" htmlFor={`${id}-family`}>
          Family name
        </label>
        <input
          ref={familyRef}
          className={styles.field}
          id={`${id}-family`}
          name="family"
          type="text"
          autoComplete="off"
          autoCapitalize="words"
          spellCheck={false}
          maxLength={100}
          placeholder="Family name"
          value={familyName}
          onChange={(event) => setFamilyName(event.target.value)}
          aria-invalid={problem !== null}
          aria-describedby={problem !== null ? `${id}-problem` : `${id}-example`}
        />
        <button className={styles.send} type="submit">
          Next
        </button>
      </form>
      <p className={styles.note} id={`${id}-example`}>
        For example: The Kelly Family.
      </p>
    </RingStage>
  );
}
