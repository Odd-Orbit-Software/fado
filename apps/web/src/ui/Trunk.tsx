import { type CSSProperties, type PointerEvent, useMemo } from "react";
import { growTrunk, type Ring, radiusAt, ringPath, ringPoint, seedOf } from "./rings.ts";
import styles from "./Trunk.module.css";

/** The radius, in the units of the drawing, of a trunk with 90 rings or more. */
const RADIUS = 160;
/** The width of the gold ring. */
const BAND = 7;
/** The angle of the line of years: up and to the right. */
const YEARS_AT = -0.85;

/** The person that a trunk shows. */
export type TrunkOf = {
  /** The id of the person. The same id always gives the same trunk. */
  id: string;
  /** The number of full years of the life. Each year is one ring. */
  rings: number;
  birthYear: number;
};

const ring = (points: number, radius: number): Ring => new Float64Array(points).fill(radius);

/** A young person has a small trunk. The size is a part of 1. */
const sizeOf = (rings: number) => 0.5 + 0.5 * Math.min(1, rings / 90);

/** How far the line of the chosen year goes past the bark. */
const PAST_BARK = 16;

/**
 * The cross-section of the tree of one person: one ring for each year of the life,
 * a heavier ring each ten years, and the years on a line as on a dated specimen.
 * `next` adds a gold ring outside the bark: the year that the next birthday completes.
 * `pick` marks one ring, counted from 0 at the heart. With `onPick`, a touch on the rings chooses a ring.
 * `marks` puts a small dot on the line of the chosen year, one for each ring that has a story.
 */
export function Trunk({
  of,
  next = false,
  pick,
  marks,
  onPick,
  label,
  className,
}: {
  of: TrunkOf;
  next?: boolean;
  pick?: number | undefined;
  marks?: readonly number[] | undefined;
  onPick?: ((ring: number) => void) | undefined;
  /** What the drawing shows, for a person who cannot see it. */
  label: string;
  className?: string;
}) {
  const hasPick = pick !== undefined;
  const size = sizeOf(of.rings);
  const drawing = useMemo(() => {
    const radius = RADIUS * size;
    const trunk =
      of.rings < 1
        ? [ring(72, 4)]
        : growTrunk({ rings: of.rings, seed: seedOf(of.id), radius, points: 72 });
    const bark = trunk[trunk.length - 1] ?? ring(72, 4);
    const outer = next ? bark.map((r) => r + BAND) : bark;
    let left = 0;
    let right = hasPick ? (bark[0] ?? 0) + PAST_BARK : 0;
    let top = 0;
    let bottom = 0;
    for (let j = 0; j < outer.length; j++) {
      const [x, y] = ringPoint(outer, (j / outer.length) * 2 * Math.PI);
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
    const years: { year: number; x: number; y: number; fine: boolean }[] = [];
    for (let k = 9; k < of.rings - 4; k += 10) {
      const [x, y] = ringPoint(trunk[k] ?? bark, YEARS_AT);
      // On a small screen the line shows each second year, so the figures have room.
      years.push({ year: of.birthYear + k + 1, x, y, fine: (k + 1) % 20 !== 0 });
    }
    return {
      trunk,
      box: [left - 3, top - 3, right - left + 6, bottom - top + 6].map((n) => n.toFixed(1)),
      paths: of.rings < 1 ? [] : trunk.map((one) => ringPath(one)),
      bark: ringPath(bark),
      outer: next ? ringPath(outer) : null,
      years,
    };
  }, [of.id, of.rings, of.birthYear, next, size, hasPick]);

  const last = drawing.paths.length - 1;
  const picked = hasPick ? drawing.trunk[Math.max(0, Math.min(pick, last))] : undefined;
  const lineEnd = (drawing.trunk[drawing.trunk.length - 1]?.[0] ?? 0) + PAST_BARK;

  /** Finds the ring under a finger or a pointer. */
  function choose(event: PointerEvent<SVGSVGElement>) {
    const toScreen = event.currentTarget.getScreenCTM();
    if (onPick === undefined || toScreen === null) {
      return;
    }
    const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(toScreen.inverse());
    const angle = Math.atan2(at.y, at.x);
    const distance = Math.hypot(at.x, at.y);
    const found = drawing.trunk.findIndex((one) => radiusAt(one, angle) >= distance);
    onPick(found === -1 ? Math.max(0, last) : found);
  }

  return (
    <svg
      className={`${styles.trunk} ${onPick !== undefined ? styles.canPick : ""} ${className ?? ""}`}
      viewBox={drawing.box.join(" ")}
      style={{ "--size": size, "--rings": of.rings } as CSSProperties}
      role="img"
      aria-label={label}
      onPointerDown={choose}
      onPointerMove={(event) => event.buttons === 1 && choose(event)}
    >
      {drawing.paths.map((d, k) => (
        <path
          // biome-ignore lint/suspicious/noArrayIndexKey: the rings of a trunk have a fixed order.
          key={k}
          className={k === last ? styles.bark : (k + 1) % 10 === 0 ? styles.decade : styles.ring}
          style={{ "--i": k } as CSSProperties}
          d={d}
        />
      ))}
      {drawing.outer !== null && (
        <g className={styles.next}>
          <path className={styles.band} fillRule="evenodd" d={`${drawing.outer}${drawing.bark}`} />
          <path className={styles.bark} d={drawing.bark} />
          <path className={styles.bandEdge} d={drawing.outer} />
        </g>
      )}
      {picked !== undefined && (
        <g className={styles.pick}>
          <path className={styles.pickRing} d={ringPath(picked)} />
          <line className={styles.pickLine} x1="0" y1="0" x2={lineEnd.toFixed(1)} y2="0" />
          {[...new Set(marks)]
            .filter((k) => k >= 0 && k <= last)
            .map((k) => (
              <circle
                key={k}
                className={styles.storyMark}
                cx={(drawing.trunk[k]?.[0] ?? 0).toFixed(1)}
                cy="0"
                r="3.4"
              />
            ))}
          <circle className={styles.pickHandle} cx={(picked[0] ?? 0).toFixed(1)} cy="0" r="6.5" />
        </g>
      )}
      {drawing.years.map(({ year, x, y, fine }) => (
        <text
          key={year}
          className={`${styles.year} ${fine ? styles.fine : ""}`}
          transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${((YEARS_AT * 180) / Math.PI + 90).toFixed(1)})`}
          textAnchor="middle"
          dy="0.35em"
        >
          {year}
        </text>
      ))}
    </svg>
  );
}

/**
 * A small trunk beside the name of a person: the bark, the heart and one ring each ten years.
 * `shown` draws only the first years of the life, so the trunk is as small as it was in that year.
 * `detail` is for a mark that is smaller than usual: "few" draws one ring each thirty years,
 * "bark" draws only the bark, and "solid" fills the bark.
 */
export function TrunkMark({
  of,
  shown,
  detail = "rings",
  className,
}: {
  of: Pick<TrunkOf, "id" | "rings">;
  shown?: number | undefined;
  detail?: "rings" | "few" | "bark" | "solid";
  className?: string;
}) {
  const mark = useMemo(() => {
    const rings = Math.max(1, of.rings);
    const count = Math.max(1, Math.min(shown ?? rings, rings));
    const trunk = growTrunk({
      rings,
      seed: seedOf(of.id),
      radius: 20,
      pith: 1.5,
      taper: 0.45,
      points: 36,
    }).slice(0, count);
    // A long life fills the mark. A short life, or a life in an earlier year, has a smaller mark.
    const bark = trunk[count - 1] ?? new Float64Array([20]);
    const mean = bark.reduce((sum, radius) => sum + radius, 0) / bark.length;
    const scale = (20 * (0.55 + 0.45 * Math.min(1, count / 80))) / mean;
    return {
      scale,
      paths: trunk.flatMap((one, k) => {
        const isBark = k === count - 1;
        const each = detail === "rings" ? 10 : detail === "few" ? 30 : 0;
        return isBark || (each > 0 && (k + 1) % each === 0)
          ? [{ d: ringPath(one, 0, 0), isBark }]
          : [];
      }),
    };
  }, [of.id, of.rings, shown, detail]);
  return (
    <svg
      className={`${styles.mark} ${className ?? ""}`}
      viewBox="0 0 48 48"
      aria-hidden="true"
      focusable="false"
    >
      <g transform={`translate(24 24) scale(${mark.scale.toFixed(3)})`}>
        {mark.paths.map(({ d, isBark }) => (
          <path
            key={d}
            className={
              !isBark ? styles.markRing : detail === "solid" ? styles.markSolid : styles.markBark
            }
            d={d}
          />
        ))}
      </g>
      {(detail === "rings" || detail === "few") && (
        <circle className={styles.heart} cx="24" cy="24" r="1.6" />
      )}
    </svg>
  );
}
