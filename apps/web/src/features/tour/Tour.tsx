import { useMemo } from "react";
import { growTrunk, ringPath } from "../../ui/rings.ts";
import { Button } from "../../ui/ui.tsx";
import styles from "./Tour.module.css";

/** Where the tour is: the offer to start, the number of a step from 0, or null when the tour is not open. */
export type TourState = "offer" | number | null;

type Step = { path: string; title: string; text: string };

/**
 * The steps of the tour. Each step opens a real page of the site and says what the page is for.
 * The member can use the page while the guide stays at the bottom of the screen.
 */
export function tourSteps({
  personPath,
}: {
  /** The page of a person to show: the member, or a person of the tree. Null when the tree is empty. */
  personPath: string | null;
}): Step[] {
  return [
    {
      path: "/",
      title: "The home page",
      text: "This page shows what comes next in the family and what is new.",
    },
    {
      path: "/tree",
      title: "The tree",
      text: "Each person is a trunk with one ring for each year of life. Choose a person to open their page.",
    },
    ...(personPath === null
      ? []
      : [
          {
            path: personPath,
            title: "The page of a person",
            text: "Move the year control to go through the life. Each member can add a picture, files and facts.",
          },
        ]),
    {
      path: "/photos",
      title: "Photos",
      text: "Each member can make an album and add photos. A link and a password show an album to a friend.",
    },
    {
      path: "/stories",
      title: "Stories",
      text: "Write what you remember. The site finds the names in your text and links them to the tree.",
    },
    {
      path: "/events",
      title: "Events",
      text: "The plans of the family are here, with the birthdays from the tree. One button answers an event.",
    },
    {
      path: "/you",
      title: "Your page",
      text: "Change your name, set a password or invite a relative. You can start this tour again from here.",
    },
  ];
}

/**
 * The mark of the tour: a small trunk with one ring for each step.
 * The rings of the steps that are done are black. The ring of the open step is gold, as the ring
 * of the year that comes next. The rings of the later steps are grey.
 */
export function TourMark({ steps, at }: { steps: number; at: number | null }) {
  const mark = useMemo(() => {
    const trunk = growTrunk({
      rings: steps,
      seed: 1978,
      radius: 20,
      pith: 3.2,
      taper: 0.1,
      points: 36,
    });
    // The bark of the last step is at the edge of the mark.
    const bark = trunk.at(-1) ?? new Float64Array([20]);
    return { scale: 21 / Math.max(...bark), rings: trunk.map((ring) => ringPath(ring, 0, 0)) };
  }, [steps]);
  return (
    <svg className={styles.mark} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <g transform={`translate(24 24) scale(${mark.scale.toFixed(3)})`}>
        {mark.rings.map((d, k) => (
          <path
            key={d}
            className={at === null || k > at ? styles.later : k === at ? styles.open : styles.done}
            d={d}
          />
        ))}
      </g>
      <circle className={styles.heart} cx="24" cy="24" r="1.4" />
    </svg>
  );
}

/**
 * The guide of the tour: a bar at the bottom of the screen that stays while the member uses the pages.
 * It first offers the tour. The member can stop at each step. `onState` gets the next state,
 * and the page to open for it.
 */
export function TourGuide({
  state,
  memberName,
  steps,
  onState,
}: {
  state: TourState;
  memberName: string;
  steps: readonly Step[];
  onState(next: TourState, path?: string): void;
}) {
  if (state === null) {
    return null;
  }
  const firstName = memberName.trim().split(/\s+/)[0] ?? memberName;
  const at = state === "offer" ? null : Math.min(state, steps.length - 1);
  const step = at === null ? undefined : steps[at];
  const isLast = at === steps.length - 1;
  const open = (next: number) => onState(next, steps[next]?.path);

  return (
    <aside className={styles.guide} aria-label="Tour of the site" data-tour="">
      <TourMark steps={steps.length} at={at} />
      <div className={styles.words} aria-live="polite">
        {step !== undefined && at !== null && (
          <p className={styles.count}>
            Step {at + 1} of {steps.length}
          </p>
        )}
        <h2 className={styles.title}>
          {step === undefined ? `Welcome, ${firstName}` : step.title}
        </h2>
        <p className={styles.text}>
          {step === undefined
            ? `Do you want a short tour of the site? It has ${steps.length} steps.`
            : step.text}
        </p>
      </div>
      <div className={styles.actions}>
        {at === null ? (
          <>
            <Button onClick={() => open(0)}>Start the tour</Button>
            <Button plain onClick={() => onState(null)}>
              No, thank you
            </Button>
          </>
        ) : (
          <>
            <Button onClick={() => (isLast ? onState(null) : open(at + 1))}>
              {isLast ? "Finish the tour" : "Next"}
            </Button>
            {at > 0 && (
              <Button plain onClick={() => open(at - 1)}>
                Back
              </Button>
            )}
            {!isLast && (
              <Button plain onClick={() => onState(null)}>
                Stop the tour
              </Button>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
