/**
 * How two people on the tree are related.
 *
 * The site shows each person in relation to the member who looks at the tree
 * ("your great-grandmother"). This file finds that relation. It has no database
 * code, so the server and the front end can both use it.
 */

export type Sex = "female" | "male";

/** The links of the tree, in the form that the search needs. */
export type KinGraph = {
  /** The parents of each person. */
  parentsOf: ReadonlyMap<string, readonly string[]>;
  /** The partners of each person, past and present. */
  partnersOf: ReadonlyMap<string, readonly string[]>;
};

/**
 * A relation by descent. `up` is the number of steps from the viewer to the
 * nearest shared ancestor. `down` is the number of steps from that ancestor to
 * the other person. A grandmother is up 2, down 0. A first cousin is up 2, down 2.
 */
export type BloodKinship = {
  kind: "blood";
  up: number;
  down: number;
  /** True for siblings who share one parent, when the tree shows that the other parents differ. */
  half: boolean;
};

export type Kinship =
  | { kind: "self" }
  | BloodKinship
  | { kind: "partner" }
  /** The person is the partner of a blood relative of the viewer. */
  | { kind: "partnerOfRelative"; relative: BloodKinship }
  /** The person is a blood relative of a partner of the viewer. */
  | { kind: "relativeOfPartner"; relative: BloodKinship };

export function buildKinGraph(input: {
  parentLinks: Iterable<{ parentId: string; childId: string }>;
  partnerships: Iterable<{ personAId: string; personBId: string }>;
}): KinGraph {
  const parentsOf = new Map<string, string[]>();
  const partnersOf = new Map<string, string[]>();
  const add = (map: Map<string, string[]>, key: string, value: string) => {
    const list = map.get(key);
    if (list === undefined) {
      map.set(key, [value]);
    } else if (!list.includes(value)) {
      list.push(value);
    }
  };
  for (const link of input.parentLinks) {
    add(parentsOf, link.childId, link.parentId);
  }
  for (const partnership of input.partnerships) {
    add(partnersOf, partnership.personAId, partnership.personBId);
    add(partnersOf, partnership.personBId, partnership.personAId);
  }
  return { parentsOf, partnersOf };
}

/** Each ancestor of a person, with the smallest number of steps to that ancestor. The person is at 0. */
function ancestorDistances(graph: KinGraph, personId: string) {
  const distances = new Map<string, number>([[personId, 0]]);
  let current = [personId];
  for (let distance = 1; current.length > 0; distance += 1) {
    const next: string[] = [];
    for (const id of current) {
      for (const parentId of graph.parentsOf.get(id) ?? []) {
        // The check also stops the search if bad data makes a loop.
        if (!distances.has(parentId)) {
          distances.set(parentId, distance);
          next.push(parentId);
        }
      }
    }
    current = next;
  }
  return distances;
}

function findBloodKinship(graph: KinGraph, viewerId: string, otherId: string): BloodKinship | null {
  const fromViewer = ancestorDistances(graph, viewerId);
  const fromOther = ancestorDistances(graph, otherId);
  let best: { up: number; down: number } | null = null;
  for (const [ancestorId, up] of fromViewer) {
    const down = fromOther.get(ancestorId);
    if (down === undefined) {
      continue;
    }
    // The nearest shared ancestor gives the closest relation.
    if (best === null || up + down < best.up + best.down) {
      best = { up, down };
    }
  }
  if (best === null) {
    return null;
  }
  return { kind: "blood", ...best, half: isHalfSibling(graph, viewerId, otherId, best) };
}

function isHalfSibling(
  graph: KinGraph,
  viewerId: string,
  otherId: string,
  steps: { up: number; down: number },
) {
  if (steps.up !== 1 || steps.down !== 1) {
    return false;
  }
  const viewerParents = graph.parentsOf.get(viewerId) ?? [];
  const otherParents = graph.parentsOf.get(otherId) ?? [];
  const shared = viewerParents.filter((id) => otherParents.includes(id));
  // If the tree has only one parent for one of them, it cannot show that the other parents differ.
  return shared.length === 1 && viewerParents.length > 1 && otherParents.length > 1;
}

/** Finds how `otherId` is related to `viewerId`. Returns null if the tree shows no relation. */
export function findKinship(graph: KinGraph, viewerId: string, otherId: string): Kinship | null {
  if (viewerId === otherId) {
    return { kind: "self" };
  }
  const blood = findBloodKinship(graph, viewerId, otherId);
  if (blood !== null) {
    return blood;
  }
  if ((graph.partnersOf.get(viewerId) ?? []).includes(otherId)) {
    return { kind: "partner" };
  }

  const closest = (candidates: (BloodKinship | null)[]) =>
    candidates
      .filter((candidate) => candidate !== null)
      .sort((a, b) => a.up + a.down - (b.up + b.down))[0] ?? null;

  const throughRelative = closest(
    (graph.partnersOf.get(otherId) ?? []).map((id) => findBloodKinship(graph, viewerId, id)),
  );
  const throughPartner = closest(
    (graph.partnersOf.get(viewerId) ?? []).map((id) => findBloodKinship(graph, id, otherId)),
  );
  if (throughRelative === null && throughPartner === null) {
    return null;
  }
  const useRelative =
    throughPartner === null ||
    (throughRelative !== null &&
      throughRelative.up + throughRelative.down <= throughPartner.up + throughPartner.down);
  return useRelative && throughRelative !== null
    ? { kind: "partnerOfRelative", relative: throughRelative }
    : { kind: "relativeOfPartner", relative: throughPartner as BloodKinship };
}

type Words = { female: string; male: string; any: string };

const choose = (words: Words, sex: Sex | null) => (sex === null ? words.any : words[sex]);

const PARENT: Words = { female: "mother", male: "father", any: "parent" };
const CHILD: Words = { female: "daughter", male: "son", any: "child" };
const SIBLING: Words = { female: "sister", male: "brother", any: "sibling" };
const PARENT_SIBLING: Words = { female: "aunt", male: "uncle", any: "aunt or uncle" };
const SIBLING_CHILD: Words = { female: "niece", male: "nephew", any: "niece or nephew" };

const ORDINALS = ["first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth"];

/** Puts "great-" before a word the given number of times. Four or more become "4× great-". */
function withGreats(count: number, word: string) {
  if (count <= 0) {
    return word;
  }
  return count <= 3 ? `${"great-".repeat(count)}${word}` : `${count}× great-${word}`;
}

function bloodWords(kinship: BloodKinship, sex: Sex | null): string {
  const { up, down } = kinship;
  if (down === 0) {
    return up === 1 ? choose(PARENT, sex) : withGreats(up - 2, `grand${choose(PARENT, sex)}`);
  }
  if (up === 0) {
    return down === 1 ? choose(CHILD, sex) : withGreats(down - 2, `grand${choose(CHILD, sex)}`);
  }
  if (up === 1 && down === 1) {
    return `${kinship.half ? "half-" : ""}${choose(SIBLING, sex)}`;
  }
  if (down === 1) {
    return withGreats(up - 2, choose(PARENT_SIBLING, sex));
  }
  if (up === 1) {
    return withGreats(down - 2, choose(SIBLING_CHILD, sex));
  }
  const degree = Math.min(up, down) - 1;
  const removed = Math.abs(up - down);
  const cousin = `${ORDINALS[degree - 1] ?? `${degree}th`} cousin`;
  if (removed === 0) {
    return cousin;
  }
  return `${cousin} ${removed === 1 ? "once" : removed === 2 ? "twice" : `${removed} times`} removed`;
}

/**
 * The English words for a relation, without "your". For example "great-grandmother",
 * "second cousin once removed" or "sister-in-law". `sex` is the sex of the other person.
 */
export function describeKinship(kinship: Kinship, sex: Sex | null): string {
  switch (kinship.kind) {
    case "self":
      return "you";
    case "blood":
      return bloodWords(kinship, sex);
    case "partner":
      return "partner";
    case "partnerOfRelative": {
      const { up, down } = kinship.relative;
      if (up === 1 && down === 0) {
        return `step${choose(PARENT, sex)}`;
      }
      if (up === 0 && down === 1) {
        return `${choose(CHILD, sex)}-in-law`;
      }
      if (up === 1 && down === 1) {
        return `${choose(SIBLING, sex)}-in-law`;
      }
      if (down === 1) {
        // The partner of an aunt or an uncle is usually called an aunt or an uncle.
        return `${withGreats(up - 2, choose(PARENT_SIBLING, sex))} by marriage`;
      }
      return `partner of your ${bloodWords(kinship.relative, null)}`;
    }
    case "relativeOfPartner": {
      const { up, down } = kinship.relative;
      if (up === 1 && down === 0) {
        return `${choose(PARENT, sex)}-in-law`;
      }
      if (up === 0 && down === 1) {
        return `step${choose(CHILD, sex)}`;
      }
      if (up === 1 && down === 1) {
        return `${choose(SIBLING, sex)}-in-law`;
      }
      return `${bloodWords(kinship.relative, sex)} of your partner`;
    }
  }
}
