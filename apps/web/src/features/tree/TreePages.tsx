import {
  displayName,
  type MilestoneFields,
  type PersonFields,
  type RelationTo,
  relativesOf,
  type TreeData,
  type TreePerson,
} from "@app/shared";
import type { ReactNode } from "react";
import { useGo } from "../../lib/route.tsx";
import { ButtonLink, PageTitle, uiStyles as ui } from "../../ui/ui.tsx";
import type { PersonPhotoView } from "../albums/words.ts";
import { type CoupleFacts, CouplePage } from "../people/CouplePage.tsx";
import { FamilyLinksPage } from "../people/FamilyLinksPage.tsx";
import { LifeDateForm } from "../people/LifeDateForm.tsx";
import { PersonForm } from "../people/PersonForm.tsx";
import type { PersonFileView } from "../people/PersonMedia.tsx";
import { PersonPage } from "../people/PersonPage.tsx";
import { firstName } from "../people/words.ts";
import { AskPage, type StoryQuestion } from "../stories/AskPage.tsx";
import type { StorySummary } from "../stories/words.ts";
import { namesOf } from "../you/who.ts";
import { type TreeChange, TreePage } from "./TreePage.tsx";

const PERSON =
  /^\/person\/([^/]+)(?:\/(edit|add\/(parent|partner|child)|ask(?:\/(\d{4}))?|couple\/([^/]+)|date\/([^/]+)|family))?$/;

/** The drawing of the tree that starts from one person. */
const FROM = /^\/tree\/from\/([^/]+)$/;

/** True for the address of a page of the tree. */
export const isTreePath = (path: string) =>
  path === "/tree" ||
  path === "/tree/list" ||
  path === "/tree/add" ||
  path === "/tree/add/me" ||
  FROM.test(path) ||
  PERSON.test(path);

/** The id of the person whose page is open. Null for a different page. */
export function openPersonId(path: string) {
  const [, id, form] = PERSON.exec(path) ?? [];
  return id !== undefined && form === undefined ? id : null;
}

/**
 * The other people on the tree, by name. The people with the first name of `person` are first.
 * With `as`, the people who are that relative of `person` now are not in the list.
 */
function othersOf(tree: TreeData, person: TreePerson, as?: RelationTo["as"]) {
  const relatives = relativesOf(tree, person.id);
  const has = new Set(
    as === "parent"
      ? relatives.parents.map((one) => one.person.id)
      : as === "partner"
        ? relatives.partners.map((one) => one.person.id)
        : as === "child"
          ? relatives.children.map((one) => one.person.id)
          : [],
  );
  const sameName = (one: TreePerson) =>
    one.givenName.toLocaleLowerCase() === person.givenName.toLocaleLowerCase() ? 0 : 1;
  return tree.people
    .filter((one) => one.id !== person.id && !has.has(one.id))
    .sort(
      (a, b) =>
        (as === undefined ? sameName(a) - sameName(b) : 0) ||
        displayName(a).localeCompare(displayName(b)) ||
        (a.birthDate ?? "").localeCompare(b.birthDate ?? ""),
    );
}

/** What the pages of the tree ask the site to do. */
export type TreeActions = {
  /** Gives the id of the new person. */
  addPerson(fields: PersonFields, relation: RelationTo | undefined): Promise<string>;
  updatePerson(id: string, fields: PersonFields): Promise<void>;
  removePerson(id: string): Promise<void>;
  /** Joins a person who is on the tree to a second person. */
  linkPerson(personId: string, relation: RelationTo): Promise<void>;
  /** Joins a second entry of a person to the entry that stays. */
  mergePeople(keepId: string, otherId: string): Promise<void>;
  setMe(personId: string | null): Promise<void>;
  undo(actionId: string): Promise<void>;
  setPicture(personId: string, picture: File): Promise<void>;
  removePicture(personId: string): Promise<void>;
  addFile(personId: string, name: string, file: File): Promise<void>;
  removeFile(fileId: string): Promise<void>;
  /** Adds a date to the life of a person, for example "Moved to Dublin". */
  addDate(personId: string, fields: MilestoneFields): Promise<void>;
  updateDate(dateId: string, fields: MilestoneFields): Promise<void>;
  removeDate(dateId: string): Promise<void>;
  /** Changes the facts of two partners as a couple. */
  setCouple(personId: string, partnerId: string, facts: CoupleFacts): Promise<void>;
  /** Removes the link between two partners. Gives the id of the action, for an undo. */
  removeCouple(personId: string, partnerId: string): Promise<string>;
  /** Removes a child from one parent or from more. Gives the id of the action, for an undo. */
  removeParents(childId: string, parentIds: string[]): Promise<string>;
  /** Asks a member for a story of a person. Gives the name of the member. */
  askStory(personId: string, question: StoryQuestion): Promise<string>;
};

/** The partners of a person, with the facts of each couple. The first couple is first. */
function couplesOf(tree: TreeData, personId: string) {
  const people = new Map(tree.people.map((one) => [one.id, one]));
  return tree.partnerships
    .filter((pair) => pair.personAId === personId || pair.personBId === personId)
    .flatMap((pair) => {
      const partner = people.get(pair.personAId === personId ? pair.personBId : pair.personAId);
      return partner === undefined
        ? []
        : [
            {
              partner,
              facts: { kind: pair.kind, startDate: pair.startDate, endDate: pair.endDate },
            },
          ];
    })
    .sort((a, b) => (a.facts.startDate ?? "9999").localeCompare(b.facts.startDate ?? "9999"));
}

/** The page that shows when the site does not have the tree. */
function NoTree({ hasProblem }: { hasProblem: boolean }) {
  return (
    <div className={ui.narrow} aria-busy={!hasProblem}>
      <PageTitle>The family tree</PageTitle>
      <p className={ui.pageText}>
        {hasProblem ? "We could not get the tree. Load the page again." : "One moment."}
      </p>
    </div>
  );
}

/**
 * Finds the page of the tree for an address: the tree, a person, or a form.
 * `tree` is "loading" or "problem" while the site does not have the tree.
 */
export function useTreePage({
  path,
  tree,
  viewerPersonId,
  now,
  changes,
  files,
  photos,
  stories,
  recipes = [],
  members,
  memberName = "",
  actions,
}: {
  path: string;
  /** The name of the member, for the form where the member adds their own entry. */
  memberName?: string;
  /** The recipes of the family. An empty list while the site gets them. */
  recipes?: readonly { id: string; title: string; personId: string | null; serves: string }[];
  /** The other members of the site, for a question to one of them. Null while the site gets them. */
  members: readonly { id: string; name: string }[] | null;
  /** The stories of the family. An empty list while the site gets them. */
  stories: readonly StorySummary[];
  tree: TreeData | "loading" | "problem";
  viewerPersonId: string | null;
  now: Date;
  changes: readonly TreeChange[] | null;
  /** The photos of the person whose page is open. Null while the site gets them. */
  photos: readonly PersonPhotoView[] | null;
  /** The files of the person whose page is open. Null while the site gets them. */
  files: readonly PersonFileView[] | null;
  actions: TreeActions;
}): { title: string; page: ReactNode } | null {
  const go = useGo();
  if (!isTreePath(path)) {
    return null;
  }
  if (typeof tree === "string") {
    return { title: "Tree", page: <NoTree hasProblem={tree === "problem"} /> };
  }
  const [, fromId] = FROM.exec(path) ?? [];
  if (path === "/tree" || path === "/tree/list" || fromId !== undefined) {
    return {
      title: "Tree",
      page: (
        <TreePage
          tree={tree}
          view={
            path === "/tree/list"
              ? { kind: "list" }
              : {
                  kind: "drawing",
                  startId: fromId === undefined ? null : decodeURIComponent(fromId),
                }
          }
          viewerPersonId={viewerPersonId}
          now={now}
          changes={changes}
          stories={stories}
          onUndo={actions.undo}
        />
      ),
    };
  }
  const add = async (fields: PersonFields, relation: RelationTo | undefined) => {
    go(`/person/${await actions.addPerson(fields, relation)}`);
  };
  if (path === "/tree/add") {
    return {
      title: "Add a person",
      page: <PersonForm key={path} job={{ do: "add" }} backTo="/tree" onSave={add} />,
    };
  }
  if (path === "/tree/add/me") {
    return {
      title: "Add yourself to the tree",
      page: (
        <PersonForm
          key={path}
          job={{ do: "add", me: namesOf(memberName) }}
          backTo="/you/tree"
          onSave={async (fields) => {
            // The new person is the member.
            const id = await actions.addPerson(fields, undefined);
            await actions.setMe(id);
            go(`/person/${id}`);
          }}
        />
      ),
    };
  }

  const [, id = "", form, as, askYear, partnerId, dateId] = PERSON.exec(path) ?? [];
  const person = tree.people.find((one) => one.id === id);
  const home = `/person/${id}`;
  if (person === undefined || form === undefined) {
    return {
      title: person === undefined ? "This person is not on the tree" : firstName(person),
      page: (
        <PersonPage
          key={id}
          tree={tree}
          viewerPersonId={viewerPersonId}
          personId={id}
          now={now}
          files={files}
          photos={photos}
          stories={stories}
          recipes={recipes}
          media={{
            setPicture: (picture) => actions.setPicture(id, picture),
            removePicture: () => actions.removePicture(id),
            addFile: (name, file) => actions.addFile(id, name, file),
            removeFile: actions.removeFile,
          }}
          onSetMe={actions.setMe}
        />
      ),
    };
  }
  if (form.startsWith("ask")) {
    return {
      title: `Ask for a story of ${firstName(person)}`,
      page: (
        <AskPage
          key={path}
          person={person}
          year={askYear === undefined ? null : Number(askYear)}
          members={members}
          onAsk={(question) => actions.askStory(id, question)}
        />
      ),
    };
  }
  if (partnerId !== undefined) {
    const couple = couplesOf(tree, id).find((one) => one.partner.id === partnerId);
    if (couple === undefined) {
      return {
        title: "This couple is not on the tree",
        page: (
          <div className={ui.narrow}>
            <PageTitle>This couple is not on the tree</PageTitle>
            <p className={ui.pageText}>
              A member possibly removed the link between the two people.
            </p>
            <p className={ui.pageText}>
              <ButtonLink to={home} plain>
                Go back to {firstName(person)}
              </ButtonLink>
            </p>
          </div>
        ),
      };
    }
    return {
      title: `${firstName(person)} and ${firstName(couple.partner)}`,
      page: (
        <CouplePage
          key={path}
          person={person}
          partner={couple.partner}
          couple={couple.facts}
          onSave={async (facts) => {
            await actions.setCouple(id, partnerId, facts);
            go(`${home}/edit`);
          }}
          onRemove={async () => {
            await actions.removeCouple(id, partnerId);
            go(home);
          }}
        />
      ),
    };
  }
  if (form === "family") {
    const parentsOf = (childId: string) =>
      new Set(
        tree.parentLinks.filter((link) => link.childId === childId).map((link) => link.parentId),
      );
    const mine = parentsOf(id);
    return {
      title: `The family of ${firstName(person)}`,
      page: (
        <FamilyLinksPage
          key={path}
          person={person}
          family={relativesOf(tree, id)}
          sharedParents={(sibling) => {
            const theirs = parentsOf(sibling.id);
            return tree.people.filter((one) => mine.has(one.id) && theirs.has(one.id));
          }}
          onRemoveParents={actions.removeParents}
          onRemoveCouple={actions.removeCouple}
          onUndo={actions.undo}
        />
      ),
    };
  }
  if (dateId !== undefined) {
    const before = tree.milestones?.find((one) => one.id === dateId && one.personId === id) ?? null;
    if (dateId !== "new" && before === null) {
      return {
        title: "This date is not on the tree",
        page: (
          <div className={ui.narrow}>
            <PageTitle>This date is not on the tree</PageTitle>
            <p className={ui.pageText}>
              <ButtonLink to={home} plain>
                Go to {firstName(person)}
              </ButtonLink>
            </p>
          </div>
        ),
      };
    }
    return {
      title: `A date in the life of ${firstName(person)}`,
      page: (
        <LifeDateForm
          key={path}
          person={person}
          before={before}
          backTo={home}
          onSave={async (fields) => {
            await (before === null
              ? actions.addDate(id, fields)
              : actions.updateDate(before.id, fields));
            go(home);
          }}
          onRemove={
            before === null
              ? undefined
              : async () => {
                  await actions.removeDate(before.id);
                  go(home);
                }
          }
        />
      ),
    };
  }
  if (form === "edit") {
    return {
      title: `Change the facts of ${firstName(person)}`,
      page: (
        <PersonForm
          key={path}
          job={{
            do: "change",
            person,
            others: othersOf(tree, person),
            couples: couplesOf(tree, id),
          }}
          backTo={home}
          onMerge={async (otherId) => {
            await actions.mergePeople(id, otherId);
            go(home);
          }}
          onSave={async (fields) => {
            await actions.updatePerson(id, fields);
            go(home);
          }}
          onRemove={async () => {
            await actions.removePerson(id);
            go("/tree");
          }}
        />
      ),
    };
  }
  return {
    title: `Add a ${as} of ${firstName(person)}`,
    page: (
      <PersonForm
        key={path}
        job={{
          do: "addTo",
          as: as as RelationTo["as"],
          of: person,
          partners: relativesOf(tree, id).partners.map((partner) => partner.person),
          others: othersOf(tree, person, as as RelationTo["as"]),
        }}
        backTo={home}
        onSave={add}
        onLink={async (personId, relation) => {
          await actions.linkPerson(personId, relation);
          go(home);
        }}
      />
    ),
  };
}
