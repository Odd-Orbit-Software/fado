/**
 * The drawing of the family tree: where each person is, and which lines join them.
 *
 * A drawing starts from one person. The partners and the descendants of that person are below,
 * one generation in each row. The ancestors of that person are above. A person is in a drawing
 * one time only. This file has no code for the screen: it gives places in columns and rows.
 */

import type { TreeData, TreePerson } from "./lifeline.ts";
import { displayName } from "./person.ts";

export type ChartPerson = {
  id: string;
  /** The centre of the person, in columns. One person is one column wide. */
  x: number;
  /** The row of the person. The top row is 0. */
  row: number;
  /**
   * `start` is the person from whom the drawing starts. `line` is a descendant of that person.
   * `partner` is a partner of one of them. `ancestor` is a person above the start.
   */
  role: "start" | "line" | "partner" | "ancestor";
  /** True when the tree has parents of this person that the drawing does not join to the person. */
  hasHiddenParents: boolean;
};

/** The line between two partners, or between the two parents of a person. */
export type CoupleLine = {
  kind: "couple";
  a: string;
  b: string;
  x1: number;
  x2: number;
  row: number;
  /** True when a third person is between the two. The line then goes above the people. */
  raised: boolean;
};

/** The line from the parents down to one child. */
export type DescentLine = {
  kind: "descent";
  childId: string;
  parentIds: string[];
  /** Where the line starts: the middle between two parents, or the one parent. */
  fromX: number;
  fromRow: number;
  /** True when the line starts below one parent, not between two. */
  solo: boolean;
  toX: number;
  toRow: number;
};

export type ChartLine = CoupleLine | DescentLine;

export type Chart = {
  startId: string;
  people: ChartPerson[];
  lines: ChartLine[];
  /** The width of the drawing in columns. */
  columns: number;
  /** The number of rows. */
  rows: number;
  /** The people of the tree who are not in this drawing. */
  missingIds: string[];
};

/** The space between two families that are side by side, in columns. */
const GAP = 0.3;

type Index = {
  people: Map<string, TreePerson>;
  parents: Map<string, { id: string; kind: string }[]>;
  children: Map<string, string[]>;
  partners: Map<string, { id: string; startDate: string | null }[]>;
};

const byBirth = (people: Map<string, TreePerson>) => (a: string, b: string) => {
  const one = people.get(a);
  const two = people.get(b);
  return (
    (one?.birthDate ?? "9999").localeCompare(two?.birthDate ?? "9999") ||
    (one === undefined ? "" : displayName(one)).localeCompare(
      two === undefined ? "" : displayName(two),
    ) ||
    a.localeCompare(b)
  );
};

function indexOf(tree: TreeData): Index {
  const people = new Map(tree.people.map((person) => [person.id, person]));
  const parents: Index["parents"] = new Map();
  const children: Index["children"] = new Map();
  const partners: Index["partners"] = new Map();
  const push = <Value>(map: Map<string, Value[]>, key: string, value: Value) => {
    const list = map.get(key);
    if (list === undefined) {
      map.set(key, [value]);
    } else {
      list.push(value);
    }
  };
  for (const link of tree.parentLinks) {
    if (people.has(link.parentId) && people.has(link.childId)) {
      push(parents, link.childId, { id: link.parentId, kind: link.kind });
      push(children, link.parentId, link.childId);
    }
  }
  for (const pair of tree.partnerships) {
    if (people.has(pair.personAId) && people.has(pair.personBId)) {
      push(partners, pair.personAId, { id: pair.personBId, startDate: pair.startDate });
      push(partners, pair.personBId, { id: pair.personAId, startDate: pair.startDate });
    }
  }
  const order = byBirth(people);
  for (const list of children.values()) {
    list.sort(order);
  }
  return { people, parents, children, partners };
}

const PARENT_ORDER = ["birth", "adoptive", "step", "foster"];

/** The two parents that a drawing shows above a person: the birth parents first. */
function shownParents(index: Index, id: string) {
  const order = byBirth(index.people);
  return [...(index.parents.get(id) ?? [])]
    .sort(
      (a, b) => PARENT_ORDER.indexOf(a.kind) - PARENT_ORDER.indexOf(b.kind) || order(a.id, b.id),
    )
    .slice(0, 2)
    .map((parent) => parent.id)
    .sort((a, b) => {
      // The father is on the left, as on most drawn trees. With no known sex, the older parent is.
      const rank = (parentId: string) => (index.people.get(parentId)?.sex === "male" ? 0 : 1);
      return rank(a) - rank(b) || order(a, b);
    });
}

/** The left edge and the right edge of a family in one row. */
type Edges = { left: number; right: number };

/** A person with the partners, and the families of the children below. */
type Unit = {
  self: string;
  /** The person and the partners, from left to right. */
  members: string[];
  groups: { parent: string | null; children: Unit[] }[];
  /** The left edge of the members. This place and the others are from the left edge of the first child family. */
  membersLeft: number;
  /** The place of each child family, in the order of the groups. */
  childLefts: number[];
  /** The edges of the family in each row. The first row is that of the members. */
  edges: Edges[];
};

/** A person above the start, with the parents above. */
type Above = {
  id: string;
  parents: Above[];
  /** The centre of the person. This place and the others are from the left edge of the first parent. */
  selfX: number;
  parentLefts: number[];
  /** The edges in each row. The first row is that of the person, and the next rows are above. */
  edges: Edges[];
};

/** Makes the drawing that starts from one person. Returns null when the tree does not have that person. */
export function drawChart(tree: TreeData, startId: string): Chart | null {
  const index = indexOf(tree);
  if (!index.people.has(startId)) {
    return null;
  }
  const order = byBirth(index.people);
  const placed = new Set<string>([startId]);

  // The ancestors first, so that no ancestor becomes the partner of a descendant.
  const above = (id: string): Above => {
    const parents: Above[] = [];
    for (const parentId of shownParents(index, id)) {
      if (!placed.has(parentId)) {
        placed.add(parentId);
        parents.push(above(parentId));
      }
    }
    if (parents.length === 0) {
      return { id, parents, selfX: 0.5, parentLefts: [], edges: [{ left: 0, right: 1 }] };
    }
    // The two parents are side by side when the rows above them permit it.
    const upper: Edges[] = [];
    const parentLefts: number[] = [];
    for (const parent of parents) {
      let left = parentLefts.length === 0 ? 0 : Number.NEGATIVE_INFINITY;
      parent.edges.forEach((edge, depth) => {
        const taken = upper[depth];
        if (taken !== undefined) {
          left = Math.max(left, taken.right + (depth === 0 ? 0 : GAP) - edge.left);
        }
      });
      parentLefts.push(left);
      parent.edges.forEach((edge, depth) => {
        const taken = upper[depth];
        upper[depth] = {
          left: Math.min(taken?.left ?? Number.POSITIVE_INFINITY, left + edge.left),
          right: Math.max(taken?.right ?? Number.NEGATIVE_INFINITY, left + edge.right),
        };
      });
    }
    const centres = parents.map((parent, at) => (parentLefts[at] ?? 0) + parent.selfX);
    const selfX = ((centres[0] ?? 0) + (centres.at(-1) ?? 0)) / 2;
    return {
      id,
      parents,
      selfX,
      parentLefts,
      edges: [{ left: selfX - 0.5, right: selfX + 0.5 }, ...upper],
    };
  };
  const ancestors = above(startId);

  const unitOf = (self: string): Unit => {
    const kids = (index.children.get(self) ?? []).filter((child) => !placed.has(child));
    // A partner is a person of a couple, or the other parent of a child.
    const partnerIds = [...(index.partners.get(self) ?? [])]
      .sort(
        (a, b) => (a.startDate ?? "9999").localeCompare(b.startDate ?? "9999") || order(a.id, b.id),
      )
      .map((partner) => partner.id);
    for (const child of kids) {
      for (const parent of index.parents.get(child) ?? []) {
        if (parent.id !== self && !partnerIds.includes(parent.id)) {
          partnerIds.push(parent.id);
        }
      }
    }
    const partners = partnerIds.filter((id) => !placed.has(id));
    for (const id of partners) {
      placed.add(id);
    }
    // With two partners, the person is between them, so each couple is side by side.
    const [first, ...others] = partners;
    const members =
      first === undefined ? [self] : others.length === 0 ? [self, first] : [first, self, ...others];

    const groups: Unit["groups"] = [];
    const groupOf = (parent: string | null) => {
      let group = groups.find((one) => one.parent === parent);
      if (group === undefined) {
        group = { parent, children: [] };
        groups.push(group);
      }
      return group;
    };
    for (const child of kids) {
      if (placed.has(child)) {
        continue;
      }
      placed.add(child);
      const other = (index.parents.get(child) ?? []).find(
        (parent) => parent.id !== self && partners.includes(parent.id),
      );
      groupOf(other?.id ?? null).children.push(unitOf(child));
    }
    // The groups go from left to right, as the parents do.
    const anchorOf = (parent: string | null) =>
      parent === null
        ? members.indexOf(self) + 0.5
        : (members.indexOf(self) + members.indexOf(parent)) / 2 + 0.5;
    groups.sort((a, b) => anchorOf(a.parent) - anchorOf(b.parent));

    const all = groups.flatMap((group) => group.children);
    if (all.length === 0) {
      return {
        self,
        members,
        groups,
        membersLeft: 0,
        childLefts: [],
        edges: [{ left: 0, right: members.length }],
      };
    }
    // Each child family is as near to the families on its left as each row permits.
    const below: Edges[] = [];
    const childLefts: number[] = [];
    for (const child of all) {
      let left = childLefts.length === 0 ? 0 : Number.NEGATIVE_INFINITY;
      child.edges.forEach((edge, depth) => {
        const taken = below[depth];
        if (taken !== undefined) {
          left = Math.max(left, taken.right + GAP - edge.left);
        }
      });
      childLefts.push(left);
      child.edges.forEach((edge, depth) => {
        const taken = below[depth];
        below[depth] = {
          left: Math.min(taken?.left ?? Number.POSITIVE_INFINITY, left + edge.left),
          right: Math.max(taken?.right ?? Number.NEGATIVE_INFINITY, left + edge.right),
        };
      });
    }
    const centreOf = (at: number) => {
      const child = all[at];
      return child === undefined
        ? 0
        : (childLefts[at] ?? 0) + child.membersLeft + child.members.indexOf(child.self) + 0.5;
    };
    const middle = (centreOf(0) + centreOf(all.length - 1)) / 2;
    // One group of children is below the middle of its parents. More groups are below the middle of the members.
    const [onlyGroup] = groups;
    const membersLeft =
      groups.length === 1 && onlyGroup !== undefined
        ? middle - anchorOf(onlyGroup.parent)
        : middle - members.length / 2;
    return {
      self,
      members,
      groups,
      membersLeft,
      childLefts,
      edges: [{ left: membersLeft, right: membersLeft + members.length }, ...below],
    };
  };
  const startUnit = unitOf(startId);

  // The start is below the middle of its ancestors.
  const startX = startUnit.membersLeft + startUnit.members.indexOf(startId) + 0.5;
  const aboveLeft = startX - ancestors.selfX;
  const depthOf = (block: Above): number =>
    block.parents.length === 0 ? 0 : 1 + Math.max(...block.parents.map(depthOf));
  const startRow = depthOf(ancestors);

  const people: ChartPerson[] = [];
  const lines: ChartLine[] = [];
  const joined = new Set<string>();
  const add = (id: string, x: number, row: number, role: ChartPerson["role"]) => {
    people.push({ id, x, row, role, hasHiddenParents: false });
  };

  const placeAbove = (block: Above, left: number, row: number) => {
    const xs = block.parents.map((parent, at) => {
      const parentLeft = left + (block.parentLefts[at] ?? 0);
      add(parent.id, parentLeft + parent.selfX, row - 1, "ancestor");
      placeAbove(parent, parentLeft, row - 1);
      return parentLeft + parent.selfX;
    });
    const [first, second] = block.parents;
    if (first === undefined) {
      return;
    }
    const x1 = xs[0] ?? 0;
    const x2 = xs.at(-1) ?? x1;
    if (second !== undefined) {
      lines.push({
        kind: "couple",
        a: first.id,
        b: second.id,
        x1,
        x2,
        row: row - 1,
        raised: false,
      });
    }
    joined.add(block.id);
    lines.push({
      kind: "descent",
      childId: block.id,
      parentIds: block.parents.map((parent) => parent.id),
      fromX: (x1 + x2) / 2,
      fromRow: row - 1,
      solo: second === undefined,
      toX: left + block.selfX,
      toRow: row,
    });
  };
  placeAbove(ancestors, aboveLeft, startRow);

  const placeUnit = (unit: Unit, left: number, row: number, isStart: boolean) => {
    const xOf = (id: string) => left + unit.membersLeft + unit.members.indexOf(id) + 0.5;
    for (const id of unit.members) {
      add(id, xOf(id), row, id === unit.self ? (isStart ? "start" : "line") : "partner");
    }
    for (const id of unit.members) {
      if (id !== unit.self) {
        const [x1, x2] = [xOf(unit.self), xOf(id)].sort((a, b) => a - b) as [number, number];
        lines.push({ kind: "couple", a: unit.self, b: id, x1, x2, row, raised: x2 - x1 > 1.01 });
      }
    }
    let at = 0;
    for (const group of unit.groups) {
      for (const child of group.children) {
        const childLeft = left + (unit.childLefts[at] ?? 0);
        at += 1;
        placeUnit(child, childLeft, row + 1, false);
        joined.add(child.self);
        lines.push({
          kind: "descent",
          childId: child.self,
          parentIds: group.parent === null ? [unit.self] : [unit.self, group.parent],
          fromX: group.parent === null ? xOf(unit.self) : (xOf(unit.self) + xOf(group.parent)) / 2,
          fromRow: row,
          solo: group.parent === null,
          toX: childLeft + child.membersLeft + child.members.indexOf(child.self) + 0.5,
          toRow: row + 1,
        });
      }
    }
  };
  placeUnit(startUnit, 0, startRow, true);

  for (const person of people) {
    person.hasHiddenParents =
      (index.parents.get(person.id) ?? []).length > 0 && !joined.has(person.id);
  }
  // The left edge of the drawing is 0.
  const edge = Math.min(...people.map((person) => person.x - 0.5));
  const fromEdge = (x: number) => Math.round((x - edge) * 1000) / 1000;
  for (const person of people) {
    person.x = fromEdge(person.x);
  }
  for (const line of lines) {
    if (line.kind === "couple") {
      line.x1 = fromEdge(line.x1);
      line.x2 = fromEdge(line.x2);
    } else {
      line.fromX = fromEdge(line.fromX);
      line.toX = fromEdge(line.toX);
    }
  }
  people.sort((a, b) => a.row - b.row || a.x - b.x);
  return {
    startId,
    people,
    lines,
    columns: Math.max(...people.map((person) => person.x + 0.5)),
    rows: Math.max(...people.map((person) => person.row)) + 1,
    missingIds: tree.people
      .map((person) => person.id)
      .filter((id) => !placed.has(id))
      .sort(order),
  };
}

/** A person with no parents on the tree, and the partner who has no parents: a drawing can start from them. */
export type ChartStart = {
  /** The person from whom the drawing starts, then the partners with no parents. */
  ids: string[];
  /** The number of descendants. */
  descendants: number;
};

/** All descendants of a person. */
function descendantsOf(index: Index, id: string) {
  const found = new Set<string>();
  const queue = [id];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    for (const child of index.children.get(next) ?? []) {
      if (!found.has(child)) {
        found.add(child);
        queue.push(child);
      }
    }
  }
  return found;
}

/**
 * The people from whom a drawing can start: each person who has children and no parents on the tree.
 * Two such people who are partners are one start. A person whose partner has parents on the tree
 * is not a start, because the drawing of the family of the partner shows the person.
 * The start with the most descendants is first.
 */
export function chartStarts(tree: TreeData): ChartStart[] {
  const index = indexOf(tree);
  const order = byBirth(index.people);
  const isFounder = (id: string) =>
    (index.parents.get(id) ?? []).length === 0 && (index.children.get(id) ?? []).length > 0;
  const founders = tree.people
    .map((person) => person.id)
    .filter(isFounder)
    .map((id) => ({ id, descendants: descendantsOf(index, id).size }))
    .sort((a, b) => b.descendants - a.descendants || order(a.id, b.id));
  const done = new Set<string>();
  const starts: ChartStart[] = [];
  for (const { id, descendants } of founders) {
    if (done.has(id)) {
      continue;
    }
    done.add(id);
    const coParents = new Set<string>((index.partners.get(id) ?? []).map((partner) => partner.id));
    for (const child of index.children.get(id) ?? []) {
      for (const parent of index.parents.get(child) ?? []) {
        coParents.add(parent.id);
      }
    }
    coParents.delete(id);
    if ([...coParents].some((other) => (index.parents.get(other) ?? []).length > 0)) {
      continue;
    }
    const ids = [id];
    for (const other of [...coParents].sort(order)) {
      if (other !== id && !done.has(other) && (index.parents.get(other) ?? []).length === 0) {
        done.add(other);
        ids.push(other);
      }
    }
    starts.push({ ids, descendants });
  }
  return starts;
}

/** A person and all the ancestors of the person. */
export function lineOf(tree: TreeData, id: string): Set<string> {
  const index = indexOf(tree);
  const line = new Set<string>();
  const queue = index.people.has(id) ? [id] : [];
  for (let next = queue.pop(); next !== undefined; next = queue.pop()) {
    if (!line.has(next)) {
      line.add(next);
      for (const parent of index.parents.get(next) ?? []) {
        queue.push(parent.id);
      }
    }
  }
  return line;
}

/**
 * The person from whom the first drawing starts. For a member who is on the tree, it is the
 * ancestor whose drawing has the most of the family. A member with no such ancestor gets the
 * largest drawing that shows the member. For other members, it is the largest family.
 */
export function firstChartStart(tree: TreeData, viewerId: string | null): string | null {
  const starts = chartStarts(tree);
  if (viewerId !== null) {
    const line = lineOf(tree, viewerId);
    if (line.size > 0) {
      const own = starts.find((start) => start.ids.some((id) => line.has(id)));
      const ownId = own?.ids.find((id) => line.has(id));
      if (ownId !== undefined) {
        return ownId;
      }
      for (const start of starts) {
        const [first] = start.ids;
        const chart = first === undefined ? null : drawChart(tree, first);
        if (first !== undefined && chart?.people.some((person) => person.id === viewerId)) {
          return first;
        }
      }
      return viewerId;
    }
  }
  return starts[0]?.ids[0] ?? tree.people[0]?.id ?? null;
}
