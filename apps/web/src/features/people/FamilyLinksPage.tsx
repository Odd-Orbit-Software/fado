import { displayName, type Relatives, type TreePerson } from "@app/shared";
import { useState } from "react";
import { Button, ButtonLink, PageTitle, Section, uiStyles as ui, useAction } from "../../ui/ui.tsx";
import styles from "./People.module.css";
import { firstName } from "./words.ts";

const bySex = (person: TreePerson, female: string, male: string, other: string) =>
  person.sex === "female" ? female : person.sex === "male" ? male : other;

/** One link of the tree that the member can remove. `words` say what the tree shows now. */
type Link = {
  key: string;
  other: TreePerson;
  words: string;
  /** What the removal does, when that is not clear from the words. */
  effect?: string;
  /** What the page says after the member removed the link. */
  after: string;
  remove(): Promise<string>;
};

/**
 * The page where a member removes a link in the family of a person that is not correct:
 * a parent, a partner, a child, a brother or a sister. The two people stay on the tree.
 * A brother or a sister has no link of their own: the tree finds them from the parents.
 * Thus the page removes that person from the children of the parents of the two.
 */
export function FamilyLinksPage({
  person,
  family,
  sharedParents,
  onRemoveParents,
  onRemoveCouple,
  onUndo,
}: {
  person: TreePerson;
  family: Relatives;
  /** For each brother or sister, the parents that the two people have together. */
  sharedParents(sibling: TreePerson): TreePerson[];
  /** Removes a child from one parent or from more. Gives the id of the action, for an undo. */
  onRemoveParents(childId: string, parentIds: string[]): Promise<string>;
  /** Removes the link between two partners. Gives the id of the action, for an undo. */
  onRemoveCouple(personId: string, partnerId: string): Promise<string>;
  onUndo(actionId: string): Promise<void>;
}) {
  const first = firstName(person);
  const home = `/person/${person.id}`;
  const [asking, setAsking] = useState<string | null>(null);
  const [removed, setRemoved] = useState<{ text: string; actionId: string } | null>(null);
  /** True after the member put a link back, until the next removal. */
  const [isBack, setIsBack] = useState(false);
  const action = useAction();
  const undo = useAction();

  const groups: { title: string; list: Link[] }[] = [
    {
      title: family.parents.length === 1 ? "Parent" : "Parents",
      list: family.parents.map(({ person: parent }) => ({
        key: `parent-${parent.id}`,
        other: parent,
        words: `${bySex(parent, "Mother", "Father", "Parent")} of ${first}`,
        after: `${displayName(parent)} is not a parent of ${first} now.`,
        remove: () => onRemoveParents(person.id, [parent.id]),
      })),
    },
    {
      title: family.partners.length === 1 ? "Partner" : "Partners",
      list: family.partners.map(({ person: partner, kind }) => ({
        key: `partner-${partner.id}`,
        other: partner,
        words:
          kind === "married"
            ? `${bySex(partner, "Wife", "Husband", "Married partner")} of ${first}`
            : `Partner of ${first}`,
        after: `${displayName(partner)} is not a partner of ${first} now.`,
        remove: () => onRemoveCouple(person.id, partner.id),
      })),
    },
    {
      title: family.children.length === 1 ? "Child" : "Children",
      list: family.children.map(({ person: child }) => ({
        key: `child-${child.id}`,
        other: child,
        words: `${bySex(child, "Daughter", "Son", "Child")} of ${first}`,
        after: `${displayName(child)} is not a child of ${first} now.`,
        remove: () => onRemoveParents(child.id, [person.id]),
      })),
    },
    {
      title: family.siblings.length === 1 ? "Brother or sister" : "Brothers and sisters",
      list: family.siblings.map(({ person: sibling }) => {
        const parents = sharedParents(sibling);
        const names = parents.map(firstName).join(" and ");
        const kind = bySex(sibling, "sister", "brother", "sibling");
        return {
          key: `sibling-${sibling.id}`,
          other: sibling,
          words: `${kind.charAt(0).toUpperCase()}${kind.slice(1)} of ${first}, also a child of ${names}`,
          effect: `This removes ${firstName(sibling)} from the children of ${names}.`,
          after: `${displayName(sibling)} is not a ${kind} of ${first} now.`,
          remove: () =>
            onRemoveParents(
              sibling.id,
              parents.map((parent) => parent.id),
            ),
        };
      }),
    },
  ].filter((group) => group.list.length > 0);

  return (
    <div className={ui.narrow}>
      <PageTitle>Remove a link in the family of {first}</PageTitle>
      <p className={ui.pageText}>
        Remove a link that is not correct. The two people stay on the tree. Then add the correct
        link on the page of {first}.
      </p>

      <div aria-live="polite">
        {removed !== null && (
          <div className={ui.stack} style={{ marginTop: "1.5rem" }}>
            <p className={ui.text}>
              <b>{removed.text}</b> The two people are on the tree.
            </p>
            {undo.message}
            <div>
              <Button
                quiet
                busy={undo.busy}
                onClick={() =>
                  void undo.run(async () => {
                    await onUndo(removed.actionId);
                    setRemoved(null);
                    setIsBack(true);
                    return undefined;
                  })
                }
              >
                Put the link back
              </Button>
            </div>
          </div>
        )}
        {removed === null && isBack && (
          <p className={ui.text} style={{ marginTop: "1.5rem" }}>
            The link is on the tree again.
          </p>
        )}
        {removed === null && undo.message}
      </div>
      {action.message}

      {groups.length === 0 && removed === null && (
        <p className={ui.pageText}>The tree shows no family for {first}.</p>
      )}

      {groups.map((group) => (
        <Section key={group.title} title={group.title}>
          <ul className={ui.rows}>
            {group.list.map((link) => (
              <li key={link.key} className={asking === link.key ? styles.askRow : undefined}>
                <span className={ui.rowText}>
                  <b>{displayName(link.other)}</b>
                  <span>{link.words}</span>
                  {asking === link.key && link.effect !== undefined && (
                    <span className={styles.effect}>{link.effect}</span>
                  )}
                </span>
                {asking === link.key ? (
                  <span className={`${ui.actions} ${styles.askActions}`}>
                    <Button
                      busy={action.busy}
                      onClick={() =>
                        void action.run(async () => {
                          const actionId = await link.remove();
                          setAsking(null);
                          setIsBack(false);
                          setRemoved({ text: link.after, actionId });
                          return undefined;
                        })
                      }
                    >
                      Yes, remove the link
                    </Button>
                    <Button plain onClick={() => setAsking(null)}>
                      Keep the link
                    </Button>
                  </span>
                ) : (
                  <Button
                    plain
                    aria-label={`Remove the link: ${displayName(link.other)}, ${link.words}`}
                    onClick={() => setAsking(link.key)}
                  >
                    Remove the link
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </Section>
      ))}

      <p style={{ marginTop: "2rem" }}>
        <ButtonLink to={home} plain>
          Go back to {first}
        </ButtonLink>
      </p>
    </div>
  );
}
