import {
  type Chart,
  type ChartLine,
  type Day,
  displayName,
  type KinGraph,
  lifeOf,
  type TreeData,
  type TreePerson,
} from "@app/shared";
import { type PointerEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PageLink } from "../../lib/route.tsx";
import { TrunkMark } from "../../ui/Trunk.tsx";
import { kinWords, lifeYears } from "../people/words.ts";
import styles from "./TreeDrawing.module.css";

/*
 * The sizes of the drawing, in sixteenths of a rem. One person is one column, and one
 * generation is one row. The style sheet has the same sizes: keep the two in step.
 */
const COL = 104;
const ROW = 160;
/** The space above the first row, for the short line to parents who are not in the drawing. */
const TOP = 12;
/** From the top of a row to the top of the trunk, and to its centre. */
const TRUNK_TOP = 16;
const TRUNK_MID = TRUNK_TOP + 24;
/** From the centre of a trunk to the end of the line between two partners. */
const TRUNK_REACH = 28;
/** From the top of a row to the line that goes across to the children. */
const ACROSS = 140;
/** From the top of a row to the start of the line below one parent. */
const BELOW_ONE = 129;

const rem = (units: number) => `${units / 16}rem`;

/**
 * The path of one line of the drawing. Each point is on the grid of the screen, so a fine line
 * is one sharp pixel wide: a line of 1px is in the middle of a pixel, and a line of 2px is between two.
 */
function pathOf(line: ChartLine, isHeavy: boolean) {
  const at = (value: number) => (isHeavy ? Math.round(value) : Math.floor(value) + 0.5);
  if (line.kind === "couple") {
    const top = TOP + line.row * ROW;
    const x1 = line.x1 * COL;
    const x2 = line.x2 * COL;
    return line.raised
      ? // A third person is between the two: the line goes above the trunks.
        `M${at(x1)} ${top + TRUNK_TOP - 3}V${at(top + 6)}H${at(x2)}V${top + TRUNK_TOP - 3}`
      : `M${x1 + TRUNK_REACH} ${at(top + TRUNK_MID)}H${x2 - TRUNK_REACH}`;
  }
  const fromTop = TOP + line.fromRow * ROW;
  const start = fromTop + (line.solo ? BELOW_ONE : TRUNK_MID);
  const end = TOP + line.toRow * ROW + TRUNK_TOP - 3;
  return `M${at(line.fromX * COL)} ${start}V${at(fromTop + ACROSS)}H${at(line.toX * COL)}V${end}`;
}

const yearOf = (date: string | null) => (date === null ? null : Number(date.slice(0, 4)));

/** The years of a life, as short as a drawing needs them. */
function shortYears(person: TreePerson) {
  const born = yearOf(person.birthDate);
  const died = yearOf(person.deathDate);
  if (born !== null && died !== null) {
    return `${born}\u2013${died}`;
  }
  return born !== null ? String(born) : died !== null ? `Died\u00a0${died}` : "";
}

/**
 * The drawn family tree. Each person is a small trunk with the name below. A line joins two
 * partners, and lines go down from the parents to each child. The drawing moves to the side
 * when it is wider than the page.
 */
export function TreeDrawing({
  tree,
  chart,
  graph,
  viewerPersonId,
  viewerLine,
  today,
  inYear,
  wanted,
  label,
}: {
  tree: TreeData;
  chart: Chart;
  graph: KinGraph;
  viewerPersonId: string | null;
  /** The member and the ancestors of the member. The lines between them are heavy. */
  viewerLine: ReadonlySet<string>;
  today: Day;
  /** An earlier year: the drawing shows only the people who were born, with trunks as small as in that year. */
  inYear: number | undefined;
  /** The words of the field "Find a person", in small letters. The other people are faint. */
  wanted: string;
  /** What the drawing shows, for a screen reader. */
  label: string;
}) {
  const people = useMemo(() => new Map(tree.people.map((one) => [one.id, one])), [tree]);
  const frame = useRef<HTMLDivElement>(null);
  const [isWide, setIsWide] = useState(false);
  const width = chart.columns * COL;
  const height = TOP + chart.rows * ROW - (ROW - BELOW_ONE);

  const isBorn = (id: string) => {
    const born = yearOf(people.get(id)?.birthDate ?? null);
    return inYear === undefined || born === null || born <= inYear;
  };
  const isFound = (person: TreePerson) =>
    wanted === "" ||
    [displayName(person), person.givenName, person.familyName, person.birthFamilyName]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase()
      .includes(wanted);

  // When the drawing opens, the start is in the middle. If the member is then outside the
  // page, the drawing moves only as far to the start as keeps the member in view.
  const viewerInChart = chart.people.some((one) => one.id === viewerPersonId);
  useLayoutEffect(() => {
    const box = frame.current;
    const start = chart.people.find((one) => one.id === chart.startId);
    if (box === null || start === undefined) {
      return;
    }
    const unit = box.scrollWidth / (chart.columns * COL);
    const side = Number.parseFloat(getComputedStyle(box).paddingLeft) || 0;
    const centreOf = (x: number) => side + x * COL * unit;
    let left = centreOf(start.x) - box.clientWidth / 2;
    const viewer = viewerInChart
      ? chart.people.find((one) => one.id === viewerPersonId)
      : undefined;
    if (viewer !== undefined) {
      const room = 0.75 * COL * unit;
      left = Math.min(left, centreOf(viewer.x) - room);
      left = Math.max(left, centreOf(viewer.x) + room - box.clientWidth);
    }
    box.scrollLeft = left;
  }, [chart, viewerInChart, viewerPersonId]);

  // The note below the drawing says when a part of the drawing is outside the page.
  useEffect(() => {
    const box = frame.current;
    if (box === null) {
      return;
    }
    const measure = () => setIsWide(box.scrollWidth > box.clientWidth + 1);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  // The first person with the wanted name comes into view.
  const firstFound =
    wanted === ""
      ? undefined
      : chart.people.find((one) => {
          const person = people.get(one.id);
          return person !== undefined && isBorn(one.id) && isFound(person);
        })?.id;
  useEffect(() => {
    if (firstFound !== undefined) {
      frame.current
        ?.querySelector(`[data-person="${CSS.escape(firstFound)}"]`)
        ?.scrollIntoView({ block: "nearest", inline: "center" });
    }
  }, [firstFound]);

  // A mouse moves the drawing with a drag. A finger moves it as it moves each page.
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button === 0) {
      drag.current = { x: event.clientX, y: event.clientY, moved: false };
    }
  }
  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const from = drag.current;
    const box = frame.current;
    if (from === null || box === null || event.buttons !== 1) {
      drag.current = null;
      return;
    }
    const dx = event.clientX - from.x;
    const dy = event.clientY - from.y;
    if (!from.moved && Math.hypot(dx, dy) < 5) {
      return;
    }
    from.moved = true;
    box.scrollLeft -= dx;
    window.scrollBy(0, -dy);
    from.x = event.clientX;
    from.y = event.clientY;
  }

  return (
    <div className={styles.block}>
      {/* The drag is an addition for a mouse. The scroll bar and the keys do the same work. */}
      <div
        ref={frame}
        className={styles.frame}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onClickCapture={(event) => {
          // The end of a drag is not a click on a person.
          if (drag.current?.moved === true) {
            event.preventDefault();
            event.stopPropagation();
          }
          drag.current = null;
        }}
      >
        <div className={styles.sheet} style={{ width: rem(width), height: rem(height) }}>
          <svg
            className={styles.lines}
            viewBox={`0 0 ${width} ${height}`}
            aria-hidden="true"
            focusable="false"
          >
            {chart.lines.map((line) => {
              const ids = line.kind === "couple" ? [line.a, line.b] : [line.childId];
              if (!ids.every(isBorn)) {
                return null;
              }
              const isOwn = line.kind === "descent" && viewerLine.has(line.childId);
              return (
                <path
                  key={`${line.kind}-${ids.join("-")}`}
                  className={isOwn ? styles.ownLine : styles.line}
                  d={pathOf(line, isOwn)}
                />
              );
            })}
            {chart.people.map((one) =>
              one.hasHiddenParents && isBorn(one.id) ? (
                <g
                  key={one.id}
                  className={styles.more}
                  transform={`translate(${Math.floor(one.x * COL) + 0.5} ${TOP + one.row * ROW})`}
                >
                  <path d={`M0 ${TRUNK_TOP - 3}V3`} />
                  <circle cx="0" cy="-0.5" r="3.5" />
                </g>
              ) : null,
            )}
          </svg>
          <ul className={styles.people} aria-label={label}>
            {chart.people.map((one) => {
              const person = people.get(one.id);
              if (person === undefined || !isBorn(one.id)) {
                return null;
              }
              const life = lifeOf(person, today);
              const name = displayName(person);
              const isViewer = one.id === viewerPersonId;
              const kin = isViewer ? "You" : (kinWords(graph, viewerPersonId, person) ?? "");
              const born = yearOf(person.birthDate);
              const died = yearOf(person.deathDate);
              const isAliveThen =
                inYear !== undefined &&
                born !== null &&
                (person.isLiving || (died !== null && died >= inYear));
              const years =
                inYear !== undefined && isAliveThen && born !== null
                  ? inYear === born
                    ? `Born\u00a0${born}`
                    : `Age\u00a0${inYear - born}`
                  : shortYears(person);
              return (
                <li
                  key={one.id}
                  className={`${styles.person} ${isFound(person) ? "" : styles.faint}`}
                  style={{ left: rem(one.x * COL), top: rem(TOP + one.row * ROW) }}
                >
                  {one.hasHiddenParents && (
                    <PageLink
                      to={`/tree/from/${one.id}`}
                      mark={false}
                      className={styles.moreLink}
                      aria-label={`Show the parents of ${name}`}
                      title={`Show the parents of ${name}`}
                      draggable={false}
                    />
                  )}
                  <PageLink
                    to={`/person/${one.id}`}
                    mark={false}
                    className={styles.link}
                    data-person={one.id}
                    aria-label={[name, kin, lifeYears(person)]
                      .filter((part) => part !== "")
                      .join(". ")}
                    draggable={false}
                  >
                    <TrunkMark
                      of={{ id: one.id, rings: life?.rings ?? 1 }}
                      shown={
                        life !== null && inYear !== undefined ? inYear - life.birthYear : undefined
                      }
                    />
                    <b>{name}</b>
                    {isViewer ? <span className={styles.you}>You</span> : <span>{years}</span>}
                  </PageLink>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {isWide && (
        <p className={styles.note}>
          The drawing is wider than the page. Move it to the side to see more.
        </p>
      )}
    </div>
  );
}
