import { z } from "zod";
import type { TreePerson } from "./lifeline.ts";
import { partialDateSchema, yearOf } from "./person.ts";

/** A name in the text of a story that a member linked to a person on the tree. */
export const storyMentionSchema = z.object({
  /** The words as they are in the text, for example "Granny Peg". */
  name: z.string().trim().min(1).max(80),
  personId: z.uuid(),
});
export type StoryMention = z.infer<typeof storyMentionSchema>;

/**
 * What a member writes for a story. The text is plain: an empty line starts a new paragraph.
 * The names in the text become links only where a member said who the person is.
 */
export const storyFieldsSchema = z.object({
  title: z.string().trim().min(1, "Give the story a title.").max(160),
  /** When the story happened. Null when the family does not know. */
  date: partialDateSchema.nullable(),
  body: z.string().trim().min(1, "Write the story.").max(60_000),
  mentions: z.array(storyMentionSchema).max(80),
  /** People who are in the story but whose names are not in the text. */
  alsoPeople: z.array(z.uuid()).max(80),
  /** Words that look like the name of a person on the tree but are not. The site does not ask again. */
  ignoredNames: z.array(z.string().trim().min(1).max(80)).max(200),
});
export type StoryFields = z.infer<typeof storyFieldsSchema>;

/** The people of a story, each one time: first the people in the text, in the order of the text. */
export function storyPeople(
  story: Pick<StoryFields, "body" | "mentions" | "alsoPeople">,
): string[] {
  const inText = storyParagraphs(story.body, story.mentions).flatMap((one) => one.people);
  return [
    ...new Set([...inText, ...story.mentions.map((one) => one.personId), ...story.alsoPeople]),
  ];
}

const LETTER = /\p{L}|\p{N}/u;

/** True when the characters from `at` to `end` are whole words, not a part of a longer word. */
function isWhole(text: string, at: number, end: number) {
  const before = at === 0 ? "" : (text[at - 1] ?? "");
  const after = text[end] ?? "";
  return !LETTER.test(before) && !LETTER.test(after);
}

type Found = { at: number; end: number; key: number };

/**
 * Finds each place where one of the names is in the text as whole words.
 * A long name wins from a short name in the same place, so "Peg Daly" is not also "Peg".
 */
function findAll(text: string, names: readonly string[]): Found[] {
  const order = names
    .map((name, key) => ({ name, key }))
    .filter((one) => one.name !== "")
    .sort((a, b) => b.name.length - a.name.length);
  const found: Found[] = [];
  for (const { name, key } of order) {
    let at = text.indexOf(name);
    while (at !== -1) {
      const end = at + name.length;
      const start = at;
      if (isWhole(text, at, end) && !found.some((one) => start < one.end && end > one.at)) {
        found.push({ at, end, key });
      }
      at = text.indexOf(name, at + 1);
    }
  }
  return found.sort((a, b) => a.at - b.at);
}

/** A piece of a paragraph: plain text, or a name that links to a person. */
export type StoryPart = { text: string; personId: string | null };
export type StoryParagraph = {
  parts: StoryPart[];
  /** The people that the paragraph names, each one time, in the order of the text. */
  people: string[];
};

/** Divides the text of a story into paragraphs, and each paragraph into text and names. */
export function storyParagraphs(body: string, mentions: readonly StoryMention[]): StoryParagraph[] {
  const names = mentions.map((one) => one.name);
  return body
    .replaceAll("\r\n", "\n")
    .split(/\n[ \t]*\n\s*/)
    .map((text) => text.trim())
    .filter((text) => text !== "")
    .map((text) => {
      const parts: StoryPart[] = [];
      const people: string[] = [];
      let from = 0;
      for (const { at, end, key } of findAll(text, names)) {
        const personId = mentions[key]?.personId ?? null;
        if (at > from) {
          parts.push({ text: text.slice(from, at), personId: null });
        }
        parts.push({ text: text.slice(at, end), personId });
        if (personId !== null && !people.includes(personId)) {
          people.push(personId);
        }
        from = end;
      }
      if (from < text.length) {
        parts.push({ text: text.slice(from), personId: null });
      }
      return { parts, people };
    });
}

/** The start of a story as one line of text, for a list. It stops at the end of a word. */
export function storyExcerpt(body: string, max = 180) {
  const text = body.replace(/\s+/g, " ").trim();
  if (text.length <= max) {
    return text;
  }
  const cut = text.slice(0, max + 1);
  const end = cut.lastIndexOf(" ");
  return `${cut.slice(0, end > max * 0.6 ? end : max).replace(/[\s,;:.–—-]+$/, "")}…`;
}

type NamedPerson = Pick<
  TreePerson,
  | "id"
  | "givenName"
  | "familyName"
  | "birthFamilyName"
  | "knownAs"
  | "birthDate"
  | "deathDate"
  | "isLiving"
> & { sex?: TreePerson["sex"] | undefined };

/** The names that a story can use for a person, for example "Peg", "Margaret" and "Peg Daly". */
export function namesOf(person: NamedPerson): string[] {
  const first = [person.knownAs, person.givenName].filter(
    (name): name is string => name !== null && name.trim().length >= 2,
  );
  const last = [person.familyName, person.birthFamilyName].filter(
    (name): name is string => name !== null && name.trim() !== "",
  );
  const names = first.flatMap((one) => [one, ...last.map((family) => `${one} ${family}`)]);
  return [...new Set(names.map((name) => name.trim()))];
}

type Sex = "female" | "male";

/** The groups of relatives of the writer that a word in a story can mean. */
type KinGroup =
  | "parents"
  | "stepParents"
  | "grandparents"
  | "greatGrandparents"
  | "partners"
  | "siblings"
  | "children"
  | "unclesAndAunts"
  | "greatUnclesAndAunts"
  | "grandchildren"
  | "niecesAndNephews"
  | "cousins"
  | "parentsInLaw"
  | "siblingsInLaw"
  | "childrenInLaw";

type KinWords = {
  group: KinGroup;
  /** Null when the word is for a woman and for a man, for example "cousin". */
  sex: Sex | null;
  /** Words that a writer uses as a name: "Mam said". They are also in the text with a small letter. */
  said?: readonly string[];
  /** Words that are a relative of the writer only after "my" or "our": "my brother". */
  my?: readonly string[];
};

/**
 * The words that a writer uses for a relative, in place of the name.
 * The list has the usual words of English and of Irish, and the words of other languages
 * that families who write English frequently keep.
 * The words for a great-grandparent, a relative by marriage and a half-brother are not here:
 * `kinAt` makes them from these words, for example "great-" + "granny" and "mother" + "-in-law".
 */
const KIN_WORDS: readonly KinWords[] = [
  {
    group: "parents",
    sex: "female",
    said: [
      ...["Mam", "Mammy", "Mammie", "Mum", "Mummy", "Mumsy", "Mom", "Mommy", "Momma", "Mama"],
      ...["Mamma", "Ma", "Maw", "Mother", "Mamaí", "Mami", "Maman", "Mutti", "Amma", "Ammi"],
    ],
  },
  {
    group: "parents",
    sex: "male",
    said: [
      ...["Dad", "Daddy", "Dada", "Da", "Daid", "Daidí", "Papa", "Pa", "Pop", "Pops", "Pappy"],
      ...["Father", "Papi", "Baba", "Abba", "Tata", "Vati"],
    ],
  },
  { group: "parents", sex: null, my: ["parent"] },
  {
    group: "stepParents",
    sex: "female",
    said: ["Stepmother", "Stepmam", "Stepmammy", "Stepmum", "Stepmom"],
  },
  { group: "stepParents", sex: "male", said: ["Stepfather", "Stepdad", "Stepda"] },
  {
    group: "grandparents",
    sex: "female",
    said: [
      ...["Granny", "Grannie", "Gran", "Grandma", "Grandmam", "Grandmama", "Grandmom"],
      ...["Grandmother", "Gram", "Grams", "Grammy", "Gramma", "Nana", "Nanna", "Nan", "Nanny"],
      ...["Nannie", "Nain", "Mamó", "Maimeó", "Móraí", "Nonna", "Oma", "Abuela", "Bubbe"],
      ...["Babcia", "Mémé", "Mamie", "Nani", "Dadi"],
    ],
  },
  {
    group: "grandparents",
    sex: "male",
    said: [
      ...["Grandad", "Granddad", "Granda", "Grandda", "Grandpa", "Grandpapa", "Grandpop"],
      ...["Grandfather", "Granddaddy", "Gramps", "Grampa", "Grampy", "Pop", "Pops", "Papa"],
      ...["Taid", "Daideó", "Daidó", "Nonno", "Opa", "Abuelo", "Zayde", "Dziadek", "Pépé"],
      ...["Papy"],
    ],
  },
  { group: "grandparents", sex: null, my: ["grandparent"] },
  { group: "partners", sex: "female", my: ["wife", "missus", "girlfriend", "fiancée"] },
  { group: "partners", sex: "male", my: ["husband", "hubby", "boyfriend", "fiancé"] },
  { group: "partners", sex: null, my: ["partner", "spouse", "other half"] },
  { group: "siblings", sex: "male", my: ["brother"] },
  { group: "siblings", sex: "female", my: ["sister"] },
  { group: "siblings", sex: null, my: ["sibling", "twin"] },
  { group: "children", sex: "male", my: ["son"] },
  { group: "children", sex: "female", my: ["daughter"] },
  { group: "children", sex: null, my: ["child"] },
  { group: "unclesAndAunts", sex: "female", said: ["Aunt", "Auntie", "Aunty", "Aintín"] },
  { group: "unclesAndAunts", sex: "male", said: ["Uncle", "Uncail"] },
  { group: "greatUnclesAndAunts", sex: "female", said: ["Grandaunt", "Grandauntie"] },
  { group: "greatUnclesAndAunts", sex: "male", said: ["Granduncle"] },
  { group: "grandchildren", sex: "male", my: ["grandson"] },
  { group: "grandchildren", sex: "female", my: ["granddaughter"] },
  { group: "grandchildren", sex: null, my: ["grandchild"] },
  { group: "niecesAndNephews", sex: "male", my: ["nephew"] },
  { group: "niecesAndNephews", sex: "female", my: ["niece"] },
  { group: "cousins", sex: null, my: ["cousin"] },
];

/** With these as a small letter, a word is a usual word of English: "pop", "nana" is not. */
const CAPITAL_ONLY = new Set(["Ma", "Da", "Pa", "Pop", "Pops", "Maw", "Gram", "Grams", "Nain"]);
/** "Father Murphy" and "Mother Teresa" are not a parent of the writer. */
const ALSO_A_TITLE = new Set(["Mother", "Father"]);

/** The group that a word means with "great-" or "grand-" before it: "great-granny", "grand-aunt". */
const ONE_OLDER: Partial<Record<KinGroup, KinGroup>> = {
  grandparents: "greatGrandparents",
  unclesAndAunts: "greatUnclesAndAunts",
};
/** The group that a word means with "-in-law" after it: "mother-in-law". */
const BY_MARRIAGE: Partial<Record<KinGroup, KinGroup>> = {
  parents: "parentsInLaw",
  siblings: "siblingsInLaw",
  children: "childrenInLaw",
};

/** The words that go before a first name: "Granny Peg", "Uncle Joe", "Great-Aunt Rose". */
const TITLE_SEX = new Map<string, Sex | null>([["cousin", null]]);
for (const { group, sex, said } of KIN_WORDS) {
  if (group === "grandparents" || group === "unclesAndAunts" || group === "greatUnclesAndAunts") {
    for (const word of said ?? []) {
      // "Nana" is a grandmother in Ireland and a grandfather in India: the title then has no sex.
      const key = word.toLowerCase();
      TITLE_SEX.set(key, TITLE_SEX.has(key) && TITLE_SEX.get(key) !== sex ? null : sex);
    }
  }
}
const TITLE_BEFORE = new RegExp(
  `(?:^|[^\\p{L}\\p{N}])((?:(?:great|grand)[- ])*(${[...TITLE_SEX.keys()].join("|")})) $`,
  "iu",
);
/** "my", "our", "my older", "my late": the words before "brother" that make it a brother of the writer. */
const MY_BEFORE =
  /(?:^|[^\p{L}\p{N}])((?:my|our)(?: (?:older|elder|eldest|oldest|younger|youngest|big|little|baby|twin|late|dear|darling|own|first|second|third|only|other))* (?:half-)?)$/iu;
/** "his mam" and "Joe's mam" are not the mother of the writer. */
const NOT_MINE_BEFORE = /(?:(?:^|[^\p{L}\p{N}])(?:his|her|their|your|a|an)|[’']s) $/iu;
const OLDER_BEFORE = /(?:^|[^\p{L}\p{N}])((?:great|grand)[- ])$/iu;
const STEP_BEFORE = /(?:^|[^\p{L}\p{N}])(step-)$/iu;
const IN_LAW_AFTER = /^-in-law(?![\p{L}\p{N}])/iu;

/** The same word with the other first letter: "mam" for "Mam". */
const otherCase = (word: string) => {
  const first = word.charAt(0);
  return (
    (first === first.toUpperCase() ? first.toLowerCase() : first.toUpperCase()) + word.slice(1)
  );
};

type KinTree = {
  people: readonly NamedPerson[];
  parentLinks: readonly { parentId: string; childId: string }[];
  partnerships?: readonly { personAId: string; personBId: string }[];
};

/** The relatives of the writer in each group. */
function relativesOfWriter(tree: KinTree, writerId: string): Record<KinGroup, NamedPerson[]> {
  const byId = new Map(tree.people.map((person) => [person.id, person]));
  const parentsOf = (ids: readonly string[]) => [
    ...new Set(
      tree.parentLinks.flatMap((link) => (ids.includes(link.childId) ? [link.parentId] : [])),
    ),
  ];
  const childrenOf = (ids: readonly string[]) => [
    ...new Set(
      tree.parentLinks.flatMap((link) => (ids.includes(link.parentId) ? [link.childId] : [])),
    ),
  ];
  const partnersOf = (ids: readonly string[]) => [
    ...new Set(
      (tree.partnerships ?? []).flatMap((pair) =>
        ids.includes(pair.personAId)
          ? [pair.personBId]
          : ids.includes(pair.personBId)
            ? [pair.personAId]
            : [],
      ),
    ),
  ];
  const without = (ids: readonly string[], not: readonly string[]) =>
    ids.filter((id) => !not.includes(id));
  /** The brothers and sisters of these people, and the partners of those brothers and sisters. */
  const siblingsAndPartners = (ids: readonly string[]) => {
    const siblings = without(childrenOf(parentsOf(ids)), ids);
    return { siblings, all: without([...siblings, ...partnersOf(siblings)], ids) };
  };

  const me = [writerId];
  const parents = parentsOf(me);
  const grandparents = parentsOf(parents);
  const greatGrandparents = parentsOf(grandparents);
  const partners = partnersOf(me);
  const siblings = without(childrenOf(parents), me);
  const children = childrenOf(me);
  const uncles = siblingsAndPartners(parents);
  const partnerSiblings = without(childrenOf(parentsOf(partners)), partners);
  const ids: Record<KinGroup, string[]> = {
    parents,
    stepParents: without(partnersOf(parents), parents),
    grandparents,
    greatGrandparents,
    partners,
    siblings,
    children,
    unclesAndAunts: uncles.all,
    greatUnclesAndAunts: siblingsAndPartners(grandparents).all,
    grandchildren: childrenOf(children),
    niecesAndNephews: without(childrenOf([...siblings, ...partnerSiblings]), [...children, ...me]),
    cousins: without(childrenOf(uncles.siblings), [...me, ...siblings]),
    parentsInLaw: parentsOf(partners),
    siblingsInLaw: without([...partnerSiblings, ...partnersOf(siblings)], [...me, ...partners]),
    childrenInLaw: without(partnersOf(children), children),
  };
  const people = (list: readonly string[]) =>
    [...new Set(list)].flatMap((id) => (id === writerId ? [] : (byId.get(id) ?? [])));
  return Object.fromEntries(
    Object.entries(ids).map(([group, list]) => [group, people(list)]),
  ) as Record<KinGroup, NamedPerson[]>;
}

/** A person with no known sex can be an answer for "aunt" and for "uncle". */
const ofSex = (people: readonly NamedPerson[], sex: Sex | null) =>
  sex === null ? [...people] : people.filter((one) => (one.sex ?? sex) === sex);

/** A name in the text that is possibly a person on the tree. The site asks the member who it is. */
export type NameQuestion = {
  /** The words as they are in the text: "Mick", "Granny Peg", "Mam", "my older brother". */
  name: string;
  /**
   * The same words with the other first letter, where the text has them: "Mam" for "mam".
   * One answer is for the two. "Tom's mam" is not such a place, because she is not a relative of the writer.
   */
  otherNames: string[];
  /** The people who are possibly this name. The most probable person is first. */
  people: string[];
  /** True when the words are a relative of the writer, not the name of a person. */
  isKin: boolean;
};

/**
 * Finds the names of people on the tree in the text of a story.
 * It gives one question for each name that the member did not link and did not ignore.
 * It never makes a link: the member answers each question.
 *
 * With `writerId`, it also finds the words for the relatives of the writer, such as "Mam",
 * "Grandad", "Auntie", "my brother" and "my mother-in-law". The answer to those is a relative
 * of the writer. A word with no such relative on the tree gets no question.
 */
export function findNames(
  story: Pick<StoryFields, "body" | "mentions" | "alsoPeople" | "ignoredNames" | "date">,
  tree: KinTree,
  /** The person who wrote the story. Null when the writer is not on the tree. */
  writerId: string | null = null,
): NameQuestion[] {
  const { body } = story;
  const known = new Set([...story.mentions.map((one) => one.name), ...story.ignoredNames]);
  const byName = new Map<string, NamedPerson[]>();
  for (const person of tree.people) {
    for (const name of namesOf(person)) {
      byName.set(name, [...(byName.get(name) ?? []), person]);
    }
  }

  // The kin words, as they can be in the text, each with the relatives that it can mean.
  const relatives = writerId === null ? null : relativesOfWriter(tree, writerId);
  type Kin = { group: KinGroup; sex: Sex | null; needsMy: boolean };
  const kinOf = new Map<string, Kin[]>();
  if (relatives !== null) {
    const add = (form: string, kin: Kin) => {
      // A person on the tree with the name "Nan" is first a name.
      if (!byName.has(form)) {
        kinOf.set(form, [...(kinOf.get(form) ?? []), kin]);
      }
    };
    for (const { group, sex, said, my } of KIN_WORDS) {
      for (const word of said ?? []) {
        add(word, { group, sex, needsMy: false });
        if (!CAPITAL_ONLY.has(word)) {
          add(otherCase(word), { group, sex, needsMy: false });
        }
      }
      for (const word of my ?? []) {
        add(word, { group, sex, needsMy: true });
      }
    }
  }

  // The names that have a link or that the member ignored keep their places in the text.
  const names = [...new Set([...byName.keys(), ...kinOf.keys(), ...known])];
  const found = findAll(body, names).map((one) => ({ ...one, name: names[one.key] ?? "" }));
  const inStory = new Set([...story.mentions.map((one) => one.personId), ...story.alsoPeople]);
  const year = story.date === null ? null : yearOf(story.date);

  /** A small number for a probable person: in the story already, then alive in the year of the story. */
  function rank(person: NamedPerson) {
    if (inStory.has(person.id)) {
      return 0;
    }
    if (year === null || person.birthDate === null) {
      return 2;
    }
    const born = yearOf(person.birthDate);
    const died = person.deathDate === null ? null : yearOf(person.deathDate);
    const alive =
      born <= year && (died === null ? person.isLiving || year - born < 110 : died >= year);
    return alive ? 1 : 3;
  }

  /** "Granny" in "Granny Peg": the title before a name, when the text has one. */
  function titleBefore(at: number) {
    const title = TITLE_BEFORE.exec(body.slice(Math.max(0, at - 40), at));
    const word = title?.[2] ?? "";
    // "pop" with a small letter is a usual word, not a title.
    return CAPITAL_ONLY.has(otherCase(word)) ? null : title;
  }
  // A kin word that is the title of the next name is not a question: "Granny Peg" is Peg.
  const titleEnds = new Set(
    found.flatMap((one) =>
      !kinOf.has(one.name) && titleBefore(one.at) !== null ? [one.at - 1] : [],
    ),
  );

  /** The relatives that a kin word in this place means, with the words around it that belong to it. */
  function kinAt(word: string, wordAt: number, wordEnd: number) {
    let at = wordAt;
    let end = wordEnd;
    const answers = new Map<string, NamedPerson>();
    const inLaw = IN_LAW_AFTER.exec(body.slice(end, end + 8));
    const before = body.slice(Math.max(0, at - 60), at);
    const step = STEP_BEFORE.exec(before);
    const older = OLDER_BEFORE.exec(before);
    const my = MY_BEFORE.exec(before);
    for (const kin of kinOf.get(word) ?? []) {
      let { group } = kin;
      let from = wordAt;
      let to = wordEnd;
      if (inLaw !== null) {
        const next = BY_MARRIAGE[group];
        if (next === undefined) {
          continue;
        }
        group = next;
        to = wordEnd + inLaw[0].length;
      }
      if (step !== null) {
        if (group !== "parents") {
          continue;
        }
        group = "stepParents";
        from = wordAt - (step[1]?.length ?? 0);
      } else if (older !== null && ONE_OLDER[group] !== undefined) {
        group = ONE_OLDER[group] ?? group;
        from = wordAt - (older[1]?.length ?? 0);
      }
      if (kin.needsMy) {
        if (my === null) {
          continue;
        }
        from = wordAt - (my[1]?.length ?? 0);
      } else if (NOT_MINE_BEFORE.test(body.slice(Math.max(0, from - 12), from))) {
        continue;
      }
      for (const person of ofSex(relatives?.[group] ?? [], kin.sex)) {
        answers.set(person.id, person);
      }
      at = Math.min(at, from);
      end = Math.max(end, to);
    }
    return { name: body.slice(at, end), people: [...answers.values()] };
  }

  const questions = new Map<string, NameQuestion>();
  for (const one of found) {
    if (known.has(one.name)) {
      continue;
    }
    let { name } = one;
    let people = byName.get(name) ?? [];
    const isKin = kinOf.has(name);
    if (isKin) {
      const isTitle = titleEnds.has(one.end);
      const isOtherTitle =
        ALSO_A_TITLE.has(name) && /^ \p{Lu}/u.test(body.slice(one.end, one.end + 2));
      if (isTitle || isOtherTitle) {
        continue;
      }
      ({ name, people } = kinAt(name, one.at, one.end));
    } else {
      const title = titleBefore(one.at);
      if (title !== null) {
        name = `${title[1]} ${name}`;
        const sex = TITLE_SEX.get((title[2] ?? "").toLowerCase()) ?? null;
        const fits = ofSex(people, sex);
        people = fits.length > 0 ? fits : people;
      }
    }
    // "mam" and "Mam" are one question, and one answer.
    const id = isKin ? name.toLowerCase() : name;
    if (people.length === 0 || known.has(name)) {
      continue;
    }
    const asked = questions.get(id);
    if (asked !== undefined) {
      if (asked.name !== name && !asked.otherNames.includes(name)) {
        asked.otherNames.push(name);
      }
      continue;
    }
    questions.set(id, {
      name,
      otherNames: [],
      people: [...people].sort((a, b) => rank(a) - rank(b)).map((person) => person.id),
      isKin,
    });
  }
  return [...questions.values()];
}
