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
import ui from "../../ui/ui.module.css";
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

/** The width and the height of a trunk mark. */
const MARK = 48;

const rem = (units: number) => `${units / 16}rem`;

/** The sizes of one view of the drawing, in sixteenths of a rem. */
type Sizes = {
  col: number;
  row: number;
  top: number;
  /** How large a trunk is, and the lines that are near it. The usual size is 1. */
  mark: number;
  across: number;
  belowOne: number;
};

/** The drawing with the names. */
const LARGE: Sizes = { col: COL, row: ROW, top: TOP, mark: 1, across: ACROSS, belowOne: BELOW_ONE };

/**
 * The whole drawing in the width of the page. The people have no names, so a row is only as
 * high as a trunk and its lines.
 */
export function wholeSizes(room: number, columns: number): Sizes {
  const col = room / columns;
  const mark = Math.min(1, (col * 0.62) / MARK);
  const row = Math.max(44, Math.round(MARK * mark * 2.3 + 14));
  return {
    col,
    row,
    top: Math.max(4, TOP * mark),
    mark,
    // The line across is in the middle, between the trunk and the lines of the next row.
    across: Math.round((row + (TRUNK_TOP + MARK - 2 + TRUNK_TOP - 3) * mark) / 2),
    belowOne: (TRUNK_TOP + MARK - 1) * mark,
  };
}

/**
 * The path of one line of the drawing. Each point is on the grid of the screen, so a fine line
 * is one sharp pixel wide: a line of 1px is in the middle of a pixel, and a line of 2px is between two.
 */
function pathOf(line: ChartLine, isHeavy: boolean, size: Sizes) {
  const at = (value: number) => (isHeavy ? Math.round(value) : Math.floor(value) + 0.5);
  const above = (TRUNK_TOP - 3) * size.mark;
  if (line.kind === "couple") {
    const top = size.top + line.row * size.row;
    const x1 = line.x1 * size.col;
    const x2 = line.x2 * size.col;
    const reach = TRUNK_REACH * size.mark;
    return line.raised
      ? // A third person is between the two: the line goes above the trunks.
        `M${at(x1)} ${top + above}V${at(top + 6 * size.mark)}H${at(x2)}V${top + above}`
      : `M${x1 + reach} ${at(top + TRUNK_MID * size.mark)}H${x2 - reach}`;
  }
  const fromTop = size.top + line.fromRow * size.row;
  const start = fromTop + (line.solo ? size.belowOne : TRUNK_MID * size.mark);
  const end = size.top + line.toRow * size.row + above;
  return `M${at(line.fromX * size.col)} ${start}V${at(fromTop + size.across)}H${at(line.toX * size.col)}V${end}`;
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
 * when it is wider than the page. The member can then also see the whole drawing in the width
 * of the page: the trunks are small and have no names, and a touch makes that part large again.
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
  /** The width that the page has for the drawing, in the unit of the drawing. */
  const [room, setRoom] = useState<number | null>(null);
  const [wantsWhole, setWantsWhole] = useState(false);
  /** The person who comes into view when the drawing is large again. */
  const goTo = useRef<string | null>(null);
  const isWide = room !== null && chart.columns * COL > room + 1;
  const isWhole = wantsWhole && isWide && room !== null;
  const size = isWhole ? wholeSizes(room, chart.columns) : LARGE;
  const width = chart.columns * size.col;
  const height = size.top + (chart.rows - 1) * size.row + size.belowOne;
  const topOf = (row: number) => size.top + row * size.row;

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
    if (box === null || start === undefined || isWhole) {
      return;
    }
    // The member touched a part of the whole drawing: that part is in the middle.
    const wanted = goTo.current;
    goTo.current = null;
    const target =
      wanted === null ? null : box.querySelector(`[data-person="${CSS.escape(wanted)}"]`);
    if (target !== null) {
      target.scrollIntoView({ block: "center", inline: "center" });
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
  }, [chart, viewerInChart, viewerPersonId, isWhole]);

  // The room for the drawing. The first measure is before the first paint.
  useLayoutEffect(() => {
    const box = frame.current;
    if (box === null) {
      return;
    }
    const measure = () => {
      const style = getComputedStyle(box);
      const sides = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight);
      const unit = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
      setRoom((box.clientWidth - (sides || 0)) / (unit || 1));
    };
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
    if (!isWhole && event.pointerType === "mouse" && event.button === 0) {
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

  /** The person of the whole drawing who is nearest to a point of the screen. */
  function nearestTo(x: number, y: number) {
    const sheet = frame.current?.firstElementChild;
    if (!sheet) {
      return null;
    }
    const box = sheet.getBoundingClientRect();
    const unit = box.width / width || 1;
    let nearest: string | null = null;
    let least = Number.POSITIVE_INFINITY;
    for (const one of chart.people) {
      if (isBorn(one.id)) {
        const dx = one.x * size.col - (x - box.left) / unit;
        const dy = topOf(one.row) + TRUNK_MID * size.mark - (y - box.top) / unit;
        if (dx * dx + dy * dy < least) {
          least = dx * dx + dy * dy;
          nearest = one.id;
        }
      }
    }
    return nearest;
  }

  return (
    <div className={styles.block}>
      {isWide && (
        <p className={styles.view}>
          <button
            type="button"
            className={ui.plain}
            onClick={() => {
              goTo.current = null;
              setWantsWhole(!isWhole);
            }}
          >
            {isWhole ? "Show the names" : "Show the whole drawing"}
          </button>
        </p>
      )}
      {/* The drag is an addition for a mouse. The scroll bar and the keys do the same work. */}
      <div
        ref={frame}
        className={`${styles.frame} ${isWhole ? styles.wholeFrame : ""}`}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onClickCapture={(event) => {
          if (isWhole) {
            // A touch on the whole drawing makes that part large. A key opens the person as usual.
            if (event.detail > 0) {
              event.preventDefault();
              event.stopPropagation();
              goTo.current = nearestTo(event.clientX, event.clientY);
              setWantsWhole(false);
            }
            return;
          }
          // The end of a drag is not a click on a person.
          if (drag.current?.moved === true) {
            event.preventDefault();
            event.stopPropagation();
          }
          drag.current = null;
        }}
      >
        <div
          className={`${styles.sheet} ${isWhole ? styles.whole : ""}`}
          style={{
            width: rem(width),
            height: rem(height),
            ["--col" as string]: rem(size.col),
            ["--mark" as string]: rem(MARK * size.mark),
            ["--trunk-top" as string]: rem(TRUNK_TOP * size.mark),
          }}
        >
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
                  d={pathOf(line, isOwn, size)}
                />
              );
            })}
            {chart.people.map((one) =>
              one.hasHiddenParents && isBorn(one.id) ? (
                <g
                  key={one.id}
                  className={styles.more}
                  transform={`translate(${Math.floor(one.x * size.col) + 0.5} ${topOf(one.row)})`}
                >
                  <path d={`M0 ${(TRUNK_TOP - 3) * size.mark}V${3 * size.mark}`} />
                  <circle cx="0" cy={-0.5 * size.mark} r={Math.max(1.5, 3.5 * size.mark)} />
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
                  style={{ left: rem(one.x * size.col), top: rem(topOf(one.row)) }}
                >
                  {one.hasHiddenParents && !isWhole && (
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
                    {...(isWhole ? { title: [name, kin].filter(Boolean).join(". ") } : {})}
                    draggable={false}
                  >
                    <TrunkMark
                      of={{ id: one.id, rings: life?.rings ?? 1 }}
                      shown={
                        life !== null && inYear !== undefined ? inYear - life.birthYear : undefined
                      }
                      {...(isWhole
                        ? {
                            className: styles.smallMark,
                            // A small trunk has no room for each ring. The trunk of the member is black.
                            detail: isViewer
                              ? ("solid" as const)
                              : MARK * size.mark < 16
                                ? ("bark" as const)
                                : MARK * size.mark < 40
                                  ? ("few" as const)
                                  : ("rings" as const),
                          }
                        : {})}
                    />
                    {!isWhole && <b>{name}</b>}
                    {!isWhole &&
                      (isViewer ? <span className={styles.you}>You</span> : <span>{years}</span>)}
                  </PageLink>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {isWide && (
        <p className={styles.note}>
          {isWhole
            ? `This is the whole drawing. ${viewerInChart ? "The black trunk is you. " : ""}Touch a part of the drawing to see the names there.`
            : "The drawing is wider than the page. Move it to the side to see more."}
        </p>
      )}
    </div>
  );
}
