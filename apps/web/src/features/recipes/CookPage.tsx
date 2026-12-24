import { useEffect, useState } from "react";
import { Button, ButtonLink, uiStyles as ui } from "../../ui/ui.tsx";
import styles from "./Recipes.module.css";
import type { RecipeView } from "./words.ts";

type Done = { ingredients: number[]; steps: number[] };
const NONE: Done = { ingredients: [], steps: [] };

/** The ticks stay in this tab of the browser, so a page that loads again keeps them. */
const key = (recipe: RecipeView) => `cook:${recipe.id}:${new Date(recipe.updatedAt).getTime()}`;

function readDone(recipe: RecipeView): Done {
  try {
    const kept = JSON.parse(sessionStorage.getItem(key(recipe)) ?? "null") as Done | null;
    return kept !== null && Array.isArray(kept.ingredients) && Array.isArray(kept.steps)
      ? kept
      : NONE;
  } catch {
    return NONE;
  }
}

function keepDone(recipe: RecipeView, done: Done) {
  try {
    sessionStorage.setItem(key(recipe), JSON.stringify(done));
  } catch {
    // A browser that keeps nothing still shows the ticks until the member loads the page again.
  }
}

/** Keeps the screen on while the page is open. Gives true while the browser does that. */
function useScreenOn() {
  const [isOn, setIsOn] = useState(false);
  useEffect(() => {
    if (!("wakeLock" in navigator)) {
      return;
    }
    let lock: WakeLockSentinel | null = null;
    let isClosed = false;
    const release = () => setIsOn(false);
    // The browser releases the lock when the member goes to a different tab. The page takes it again.
    function take() {
      if (document.visibilityState !== "visible" || lock?.released === false) {
        return;
      }
      navigator.wakeLock.request("screen").then(
        (taken) => {
          if (isClosed) {
            void taken.release();
            return;
          }
          lock = taken;
          taken.addEventListener("release", release);
          setIsOn(true);
        },
        // A device with a low battery can refuse. The page then works as each other page.
        () => setIsOn(false),
      );
    }
    take();
    document.addEventListener("visibilitychange", take);
    return () => {
      isClosed = true;
      document.removeEventListener("visibilitychange", take);
      lock?.removeEventListener("release", release);
      void lock?.release();
    };
  }, []);
  return isOn;
}

/**
 * A recipe for the kitchen: large type, and the screen stays on.
 * The member ticks an ingredient that is on the table and a step that is done.
 * The first step that is not done has a line beside it.
 */
export function CookPage({ recipe }: { recipe: RecipeView }) {
  const [done, setDone] = useState(() => readDone(recipe));
  const isOn = useScreenOn();
  const home = `/recipes/${recipe.id}`;

  function tick(list: keyof Done, index: number) {
    const now = done[list].includes(index)
      ? done[list].filter((one) => one !== index)
      : [...done[list], index];
    const next = { ...done, [list]: now };
    setDone(next);
    keepDone(recipe, next);
  }
  const current = recipe.steps.findIndex((_step, index) => !done.steps.includes(index));
  const hasTicks = done.ingredients.length + done.steps.length > 0;

  return (
    <article className={styles.cookPage}>
      <h1 className={ui.title}>{recipe.title}</h1>
      <p className={ui.pageText}>
        Touch an ingredient that you have, and a step that is done.
        {isOn && " The screen stays on while this page is open."}
      </p>

      <section aria-labelledby="cook-ingredients">
        <h2 className={ui.sectionTitle} id="cook-ingredients">
          Ingredients
        </h2>
        <ul className={styles.ticks}>
          {recipe.ingredients.map((ingredient, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: the ingredients of a recipe have a fixed order.
            <li key={index} className={styles.tickRow}>
              <label className={styles.tick}>
                <input
                  type="checkbox"
                  checked={done.ingredients.includes(index)}
                  onChange={() => tick("ingredients", index)}
                />
                <span>{ingredient}</span>
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="cook-steps">
        <h2 className={ui.sectionTitle} id="cook-steps">
          Steps
        </h2>
        <ol className={styles.ticks}>
          {recipe.steps.map((step, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: the steps of a recipe have a fixed order.
              key={index}
              className={`${styles.tickRow} ${index === current ? styles.now : ""}`}
              aria-current={index === current ? "step" : undefined}
            >
              <label className={`${styles.tick} ${styles.tickStep}`}>
                <input
                  type="checkbox"
                  checked={done.steps.includes(index)}
                  onChange={() => tick("steps", index)}
                />
                <span>
                  <b className={styles.tickFigure}>{index + 1}</b> {step}
                </span>
              </label>
            </li>
          ))}
        </ol>
        {current === -1 && (
          <p className={styles.allDone} role="status">
            Each step is done.
          </p>
        )}
      </section>

      <p className={`${ui.actions} ${styles.cookEnd}`}>
        <ButtonLink to={home} quiet>
          Go back to the recipe
        </ButtonLink>
        {hasTicks && (
          <Button
            plain
            onClick={() => {
              setDone(NONE);
              keepDone(recipe, NONE);
            }}
          >
            Remove each tick
          </Button>
        )}
      </p>
    </article>
  );
}
