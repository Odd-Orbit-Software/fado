import { familyInitials } from "@app/shared";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import rings from "../../assets/plates/rings.png";
import fullPlate from "../../assets/plates/rings-full.json";
import ringsFull from "../../assets/plates/rings-full.png";
import ringsFullMedium from "../../assets/plates/rings-full-medium.png";
import ringsFullSmall from "../../assets/plates/rings-full-small.png";
import ringsWide from "../../assets/plates/rings-wide.png";
import styles from "./RingStage.module.css";

export { styles as ringStyles };

export type RingStageProps = {
  /** The headline at the heart of the page. For most pages it is the name of the family. */
  title: string;
  /** The address of the crest image. Null shows the initials of the title. */
  crestUrl: string | null;
  /** The words and the controls inside the clear pocket of the rings. */
  children: ReactNode;
  /** The part below the rings. */
  below?: ReactNode;
  /** True when the pocket holds three controls, so the lines above them are smaller. */
  compact?: boolean;
};

type YearLabel = { year: number; x: number; y: number; turn: string };

const THIS_YEAR = new Date().getFullYear();

/**
 * The years on the rings, where the comp has them.
 * `x` and `y` are the middle of each label in the units of the comp.
 * The newest ring always has the present year.
 */
const YEARS_FULL: YearLabel[] = [
  { year: 1900, x: 972, y: 791, turn: "34deg" },
  { year: 1950, x: 1093, y: 598, turn: "34deg" },
  { year: 2000, x: 1269, y: 341, turn: "37deg" },
  { year: THIS_YEAR, x: 1427, y: 131, turn: "40deg" },
];

/**
 * The same years for a phone, where the right side of the rings is off the screen.
 * The present year is on the newest ring, below the form.
 */
const YEARS_PHONE: YearLabel[] = [
  { year: 1900, x: 972, y: 791, turn: "34deg" },
  { year: 1950, x: 1093, y: 598, turn: "34deg" },
  { year: 2000, x: 1092, y: 293, turn: "27deg" },
  { year: THIS_YEAR, x: 768, y: 2141, turn: "0deg" },
];

/**
 * The same years for a screen that has the form beside the tree. The plate of the full trunk
 * has its own rings, and `rings-full.json` has the place of each year on them.
 */
const YEARS_TRUNK: YearLabel[] = [1900, 1950, 2000, THIS_YEAR].flatMap((year, index) => {
  const place = fullPlate.years[index];
  if (place === undefined) {
    return [];
  }
  // The other places are in the units of the comp, with the heart at 768, 1055. These are too.
  return {
    year,
    x: place.x - fullPlate.heartX + 768,
    y: place.y - fullPlate.heartY + 1055,
    turn: `${place.turn}deg`,
  };
});

/** The heart of the tree is at 768, 1055 in the units of the comp. */
const distanceFromHeart = (x: number, y: number) => Math.round(Math.hypot(x - 768, y - 1055));

/**
 * A screen with this shape has the trunk on the left and the words on the right.
 * The style sheet has the same condition.
 */
const BESIDE =
  "(min-aspect-ratio: 5/4) and (min-width: 48rem), (min-aspect-ratio: 3/2) and (min-width: 40rem)";
/** The width of the trunk on such a screen, for the browser to choose the picture with the correct line weight. */
const TRUNK_WIDTH = "min(150svh, max(118svh, 85vw))";

/** The width of one line of the title at the full size, in ems of the title. */
const FULL_LINE = 10.2;
/** The smallest size of a title on one line, as a part of the full size. */
const LEAST_FIT = 0.74;
/** The typeface of the title, at a size that is easy to measure. The style sheet has the same typeface. */
const TITLE_FONT = '600 100px "Brygada 1918"';
/** The width of a letter of the title in ems, for the time before the typeface is ready. */
const USUAL_LETTER = 0.5;

let canvas: HTMLCanvasElement | null = null;

/** The width of the title on one line, in ems. It is a measurement when the typeface is ready. */
function titleWidth(title: string) {
  if (document.fonts.check(TITLE_FONT, title)) {
    canvas ??= document.createElement("canvas");
    const pen = canvas.getContext("2d");
    if (pen !== null) {
      pen.font = TITLE_FONT;
      return pen.measureText(title).width / 100;
    }
  }
  return title.length * USUAL_LETTER;
}

/**
 * A long title gets smaller letters, so that it stays on one line inside the rings.
 * A very long title has two lines. It is always larger than the line of text below it.
 */
function titleFit(title: string, width: number) {
  const oneLine = FULL_LINE / width;
  if (oneLine >= LEAST_FIT) {
    return { fit: Math.min(1, oneLine), lines: 1 };
  }
  // On two lines, each line has half of the title, and 4 letters more for an uneven break.
  const twoLines = FULL_LINE / (width / 2 + (4 * width) / title.length);
  return { fit: Math.min(LEAST_FIT, Math.max(0.62, twoLines)), lines: 2 };
}

/**
 * The cross-section of the family's tree, with a clear pocket for words and controls.
 * Each page that a person can open before they log in uses it.
 */
export function RingStage({ title, crestUrl, children, below, compact = false }: RingStageProps) {
  const ringsRef = useRef<HTMLImageElement>(null);
  const [ringsReady, setRingsReady] = useState(false);

  // The growth starts when the picture of the rings is ready, so that it does not run on an empty page.
  useEffect(() => {
    const image = ringsRef.current;
    if (image === null) {
      return;
    }
    if (image.complete) {
      setRingsReady(true);
      return;
    }
    const ready = () => setRingsReady(true);
    image.addEventListener("load", ready, { once: true });
    return () => image.removeEventListener("load", ready);
  }, []);

  // The width of the title is an estimate until the typeface of the title is ready.
  const [width, setWidth] = useState(() => titleWidth(title));
  useEffect(() => {
    let isLive = true;
    setWidth(titleWidth(title));
    document.fonts.load(TITLE_FONT, title).then(
      () => isLive && setWidth(titleWidth(title)),
      () => {},
    );
    return () => {
      isLive = false;
    };
  }, [title]);

  const { fit, lines } = titleFit(title, width);
  const initials = familyInitials(title);
  // The style sheet needs the size of the full plate, the place of its heart and the distance to its bark.
  const plateFacts = {
    "--full-size": fullPlate.size,
    "--full-x": fullPlate.heartX,
    "--full-y": fullPlate.heartY,
    "--full-reach": fullPlate.reach,
  } as CSSProperties;
  const stageClass = [styles.stage, ringsReady ? styles.grown : "", compact ? styles.compact : ""]
    .filter(Boolean)
    .join(" ");

  return (
    <main className={styles.page}>
      <div className={stageClass} style={plateFacts}>
        <div className={styles.trunk}>
          <picture>
            <source
              media={BESIDE}
              sizes={TRUNK_WIDTH}
              srcSet={`${ringsFullSmall} 640w, ${ringsFullMedium} 1200w, ${ringsFull} 2400w`}
            />
            <source media="(min-aspect-ratio: 2/3)" srcSet={ringsWide} />
            <img ref={ringsRef} className={styles.rings} src={rings} alt="" />
          </picture>
          {/* The years are a picture of time for the eye. A screen reader does not need them. */}
          <div aria-hidden="true">
            {[
              ...YEARS_FULL.map((label) => ({ ...label, only: styles.fullOnly })),
              ...YEARS_PHONE.map((label) => ({ ...label, only: styles.phoneOnly })),
              ...YEARS_TRUNK.map((label) => ({ ...label, only: styles.trunkOnly })),
            ].map(({ year, x, y, turn, only }) => (
              <span
                key={`${year}-${only}`}
                className={`${styles.year} ${only}`}
                style={
                  {
                    "--x": x,
                    "--y": y,
                    "--turn": turn,
                    "--r": distanceFromHeart(x, y),
                  } as CSSProperties
                }
              >
                {year}
              </span>
            ))}
          </div>
          <div className={styles.heart}>
            {crestUrl !== null ? (
              <img className={styles.crest} src={crestUrl} alt="The family crest" />
            ) : initials === "" ? (
              <span className={styles.pith} />
            ) : (
              // The name of the family is in the headline, so a screen reader does not need the initials.
              <span className={styles.initials} data-letters={initials.length} aria-hidden="true">
                {initials}
              </span>
            )}
          </div>
        </div>

        <div className={styles.words}>
          <div className={styles.content}>
            <h1
              className={`${styles.name} ${lines === 2 ? styles.nameTwoLines : styles.nameOneLine}`}
              style={{ "--fit": fit.toFixed(3) } as CSSProperties}
            >
              {title}
            </h1>
            {children}
          </div>
          {below !== undefined && <div className={styles.below}>{below}</div>}
        </div>
      </div>
    </main>
  );
}
