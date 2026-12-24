import { type ReactNode, useId } from "react";
import { RingStage, ringStyles as styles } from "./RingStage.tsx";

export type MessagePageProps = {
  /** The headline at the heart of the page. For most pages it is the name of the family. */
  title: string;
  crestUrl: string | null;
  heading: string;
  text: string;
  /** One thing that the person can do next. */
  action?: { label: string; onClick(): void } | undefined;
  below?: ReactNode;
};

/** A page that tells the person one thing, with one thing to do next at most. */
export function MessagePage({ title, crestUrl, heading, text, action, below }: MessagePageProps) {
  const id = useId();
  return (
    <RingStage title={title} crestUrl={crestUrl} below={below}>
      <section className={styles.sent} aria-labelledby={id}>
        <h2 className={styles.sentHeading} id={id}>
          {heading}
        </h2>
        <p className={styles.sentText}>{text}</p>
        {action !== undefined && (
          <button className={styles.textButton} type="button" onClick={action.onClick}>
            {action.label}
          </button>
        )}
      </section>
    </RingStage>
  );
}
