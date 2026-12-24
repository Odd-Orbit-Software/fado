import type { TreeData, TreePerson } from "@app/shared";
import { useState } from "react";
import { useGo } from "../../lib/route.tsx";
import {
  Button,
  ButtonLink,
  Field,
  PageTitle,
  Section,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import { PersonRow } from "../people/PersonRow.tsx";
import { dayOf, firstName } from "../people/words.ts";
import styles from "./Who.module.css";
import { peopleFound, peopleNamed, whoWords } from "./who.ts";

/**
 * The page where a member says which person of the tree they are. The site then shows each
 * person as a relative of the member. A new member gets this page one time, before the home page.
 */
export function WhoPage({
  memberName,
  tree,
  viewerPersonId,
  now,
  onSetMe,
}: {
  memberName: string;
  tree: TreeData | "loading" | "problem";
  /** The person of the tree who is the member. Null when the site does not know. */
  viewerPersonId: string | null;
  now: Date;
  /** Links the member to a person of the tree. Null removes the link. */
  onSetMe(personId: string | null): Promise<void>;
}) {
  const go = useGo();
  const [wanted, setWanted] = useState("");
  const action = useAction();

  if (typeof tree === "string") {
    return (
      <div className={ui.narrow} aria-busy={tree === "loading"}>
        <PageTitle>Who are you on the tree?</PageTitle>
        <p className={ui.pageText}>
          {tree === "problem" ? "We could not get the tree. Load the page again." : "One moment."}
        </p>
      </div>
    );
  }

  const today = dayOf(now);
  const me = tree.people.find((one) => one.id === viewerPersonId);
  const named = peopleNamed(memberName, tree.people);
  const found = peopleFound(wanted, tree.people).filter(
    (person) => !named.some((one) => one.id === person.id),
  );
  const choose = (person: TreePerson) =>
    void action.run(async () => {
      await onSetMe(person.id);
      go(`/person/${person.id}`);
      return undefined;
    });
  const rows = (people: readonly TreePerson[]) => (
    <ul className={`${ui.rows} ${styles.people}`}>
      {people.map((person) => (
        <li key={person.id}>
          <PersonRow person={person} text={whoWords(tree, person)} today={today} />
          <span className={styles.act}>
            <Button
              quiet
              busy={action.busy}
              aria-label={`This is me: ${[person.givenName, person.familyName].filter(Boolean).join(" ")}`}
              onClick={() => choose(person)}
            >
              This is me
            </Button>
          </span>
        </li>
      ))}
    </ul>
  );

  if (me !== undefined) {
    return (
      <div className={ui.narrow}>
        <PageTitle>You on the tree</PageTitle>
        <p className={ui.pageText}>
          The tree shows each person as your relative, for example “Your grandmother”.
        </p>
        <Section title={`You are ${firstName(me)}`}>
          <div className={ui.stack}>
            <PersonRow person={me} text={whoWords(tree, me)} today={today} />
            {action.message}
            <div>
              <Button
                quiet
                busy={action.busy}
                onClick={() =>
                  void action.run(async () => {
                    await onSetMe(null);
                    return undefined;
                  })
                }
              >
                This is not me
              </Button>
            </div>
          </div>
        </Section>
      </div>
    );
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>Who are you on the tree?</PageTitle>
      <p className={ui.pageText}>
        Tell the site, and the tree shows each person as your relative, for example “Your
        grandmother”.
      </p>
      {action.message}

      {named.length > 0 && <Section title="People with your name">{rows(named)}</Section>}

      {tree.people.length > 0 && (
        <Section title={named.length > 0 ? "A different person" : "Find yourself"}>
          <Field
            label="Type your name"
            hint="The list shows the living people of the tree."
            name="who"
            type="search"
            autoComplete="off"
            value={wanted}
            onChange={(event) => setWanted(event.target.value)}
          />
          <div aria-live="polite">
            {found.length > 0
              ? rows(found)
              : wanted.trim().length > 1 && (
                  <p className={`${ui.text} ${styles.none}`}>
                    {named.length > 0
                      ? "No other living person on the tree has this name."
                      : "No living person on the tree has this name."}
                  </p>
                )}
          </div>
        </Section>
      )}

      <Section title="You are not on the tree">
        <div className={ui.stack}>
          <p className={ui.text}>
            Add yourself. Then add your parents, and the tree knows your relatives.
          </p>
          <div>
            <ButtonLink to="/tree/add/me" quiet>
              Add yourself to the tree
            </ButtonLink>
          </div>
        </div>
      </Section>

      <p className={styles.later}>
        <ButtonLink to="/" plain>
          Do this later
        </ButtonLink>
      </p>
    </div>
  );
}
