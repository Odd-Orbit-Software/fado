import { PRODUCT_NAME } from "@app/shared";
import { useId } from "react";
import { ringStyles as styles } from "./RingStage.tsx";

const INSIDE = ["Photos", "The tree", "Stories", "Events"];

/** The part below the rings: what a family site holds, and the name of the software. */
export function Inside() {
  const id = useId();
  return (
    <>
      <section aria-labelledby={id}>
        <h2 className={styles.insideHeading} id={id}>
          What's inside
        </h2>
        <ul className={styles.insideList}>
          {INSIDE.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <p className={styles.madeWith}>Made with {PRODUCT_NAME}</p>
    </>
  );
}
