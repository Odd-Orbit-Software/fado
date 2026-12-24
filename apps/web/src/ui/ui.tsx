import {
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { messageOf } from "../lib/problem.ts";
import { PageLink } from "../lib/route.tsx";
import { AlertIcon, CheckIcon, ChevronIcon } from "./icons.tsx";
import styles from "./ui.module.css";

export { styles as uiStyles };

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(" ");

type ButtonLook = {
  /** A second action: a white button with a black line. */
  quiet?: boolean | undefined;
  /** An action that is not the main one: underlined words, with no box. */
  plain?: boolean | undefined;
  wide?: boolean | undefined;
};

const buttonClass = ({ quiet, plain, wide }: ButtonLook) =>
  plain ? styles.plain : join(styles.button, quiet && styles.quiet, wide && styles.wide);

/** A button. While `busy` is true the button stays in the tab order and does nothing. */
export function Button({
  quiet,
  plain,
  wide,
  busy = false,
  onClick,
  ...rest
}: ButtonLook & { busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={buttonClass({ quiet, plain, wide })}
      aria-disabled={busy}
      onClick={(event) => {
        if (busy) {
          event.preventDefault();
        } else {
          onClick?.(event);
        }
      }}
      {...rest}
    />
  );
}

/** A link to a page of the site that looks like a button. */
export function ButtonLink({
  to,
  children,
  "aria-label": label,
  ...look
}: ButtonLook & { to: string; children: ReactNode; "aria-label"?: string }) {
  return (
    <PageLink to={to} className={buttonClass(look)} aria-label={label}>
      {children}
    </PageLink>
  );
}

/** A text field with a label that the member can always see. */
export function Field({
  label,
  hint,
  problemId,
  ...rest
}: {
  label: string;
  hint?: string;
  /** The id of the problem line, when the field has a problem. */
  problemId?: string | undefined;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className={styles.fieldBlock}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {hint !== undefined && (
        <p className={styles.hint} id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <input
        className={styles.field}
        id={id}
        aria-invalid={problemId !== undefined}
        aria-describedby={join(hint !== undefined && `${id}-hint`, problemId) || undefined}
        {...rest}
      />
    </div>
  );
}

/** A field for many lines of text. It gets taller as the member writes. */
export function TextArea({
  label,
  hint,
  className,
  ...rest
}: { label: string; hint?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <div className={styles.fieldBlock}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {hint !== undefined && (
        <p className={styles.hint} id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <textarea
        className={`${styles.field} ${styles.area} ${className ?? ""}`}
        id={id}
        {...rest}
        aria-describedby={
          join(hint !== undefined && `${id}-hint`, rest["aria-describedby"]) || undefined
        }
      />
    </div>
  );
}

/** A list of choices with a label that the member can always see. */
export function SelectField({
  label,
  hint,
  children,
  ...rest
}: { label: string; hint?: string } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <div className={styles.fieldBlock}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {hint !== undefined && (
        <p className={styles.hint} id={`${id}-hint`}>
          {hint}
        </p>
      )}
      <select
        className={`${styles.field} ${styles.select}`}
        id={id}
        aria-describedby={hint !== undefined ? `${id}-hint` : undefined}
        {...rest}
      >
        {children}
      </select>
    </div>
  );
}

/** A box that the member ticks, with its words beside it. */
export function Check({
  label,
  ...rest
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={styles.check}>
      <input type="checkbox" {...rest} />
      {label}
    </label>
  );
}

/** The title of a page. */
export function PageTitle({ children }: { children: ReactNode }) {
  return <h1 className={styles.title}>{children}</h1>;
}

/** One part of a page, with its title. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 className={styles.sectionTitle} id={id}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The first letters of a name in a circle. It stands for a member who has no picture. */
export function Initials({ children }: { children: string }) {
  return (
    <span className={styles.initials} aria-hidden="true">
      {children}
    </span>
  );
}

/** A row that is one large link to another page of the site. */
export function GoRow({ to, label, text }: { to: string; label: string; text?: string }) {
  return (
    <PageLink to={to} className={styles.go}>
      <span className={styles.rowText}>
        <b>{label}</b>
        {text !== undefined && <span>{text}</span>}
      </span>
      <ChevronIcon />
    </PageLink>
  );
}

type ActionState = { busy: boolean; problem: string | null; done: string | null };

/**
 * The state of one request to the server: busy, then a problem or a result.
 * `run` gets a function that can give the sentence to show after the request.
 */
export function useAction() {
  const [state, setState] = useState<ActionState>({ busy: false, problem: null, done: null });
  const id = useId();
  const line = useRef<HTMLDivElement>(null);
  const shown = state.problem ?? state.done;

  // The fixed menu of a phone must not hide the answer to a form.
  useEffect(() => {
    if (shown !== null) {
      line.current?.scrollIntoView({ block: "nearest" });
    }
  }, [shown]);

  async function run(action: () => Promise<string | undefined>) {
    if (state.busy) {
      return;
    }
    setState({ busy: true, problem: null, done: null });
    try {
      const done = await action();
      setState({ busy: false, problem: null, done: done ?? null });
    } catch (error) {
      setState({ busy: false, problem: messageOf(error), done: null });
    }
  }

  return {
    ...state,
    run,
    /** Give this to `Field`, so a screen reader reads the problem with the field. */
    problemId: state.problem === null ? undefined : `${id}-problem`,
    /** The line of a form, above its button. It is always in the page, so a screen reader hears a change. */
    message: (
      <div className={styles.messageLine} aria-live="polite" ref={line}>
        {state.problem !== null && (
          <p className={join(styles.message, styles.problem)} id={`${id}-problem`}>
            <AlertIcon />
            {state.problem}
          </p>
        )}
        {state.done !== null && (
          <p className={styles.message}>
            <CheckIcon />
            {state.done}
          </p>
        )}
      </div>
    ),
  };
}
