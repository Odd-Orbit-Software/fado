import { displayName, type TreePerson } from "@app/shared";
import { type FormEvent, useMemo, useState } from "react";
import {
  Button,
  ButtonLink,
  PageTitle,
  SelectField,
  TextArea,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import { firstName, lifeYears } from "../people/words.ts";
import styles from "./Recipes.module.css";

/** What a member asks a second member: a recipe of one person, or a recipe of the family. */
export type RecipeQuestion = { toAccountId: string; personId: string | null; question: string };

/**
 * Asks a member for a recipe. The member who gets the question gets an email
 * with a link to the form for a recipe.
 */
export function AskRecipePage({
  people,
  ofPersonId,
  members,
  onAsk,
}: {
  people: readonly TreePerson[];
  /** The person whose page the member came from. */
  ofPersonId?: string | undefined;
  /** The other members of the site. Null while the server has not answered. */
  members: readonly { id: string; name: string }[] | null;
  /** Sends the question. Gives the name of the member who gets it. */
  onAsk(question: RecipeQuestion): Promise<string>;
}) {
  const from = people.find((one) => one.id === ofPersonId);
  const home = from === undefined ? "/recipes" : `/person/${from.id}`;
  const back = from === undefined ? "Go back to the recipes" : `Go back to ${firstName(from)}`;
  const [to, setTo] = useState("");
  const [personId, setPersonId] = useState(from?.id ?? "");
  const [question, setQuestion] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const send = useAction();
  const sorted = useMemo(
    () => [...people].sort((a, b) => displayName(a).localeCompare(displayName(b))),
    [people],
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    void send.run(async () => {
      if (to === "") {
        throw new Error("Choose the member who gets your question.");
      }
      setSentTo(
        await onAsk({ toAccountId: to, personId: personId === "" ? null : personId, question }),
      );
      return undefined;
    });
  }

  if (sentTo !== null) {
    return (
      <div className={ui.narrow}>
        <PageTitle>Your question is on its way</PageTitle>
        <p className={ui.pageText}>
          {sentTo} gets an email with your question and a link to add the recipe. The recipe shows
          with the recipes of the family when it is there.
        </p>
        <div className={`${ui.actions} ${styles.formStart}`}>
          <ButtonLink to={home} quiet>
            {back}
          </ButtonLink>
          <Button
            plain
            onClick={() => {
              setSentTo(null);
              setTo("");
            }}
          >
            Ask one more member
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>Ask for a recipe</PageTitle>
      <p className={ui.pageText}>
        A relative possibly has the recipe on paper, or knows it by heart. The site sends your
        question by email, with a link to add the recipe.
      </p>
      {members !== null && members.length === 0 ? (
        <>
          <p className={ui.pageText}>You are the only member now. First ask a relative to join.</p>
          <p className={ui.pageText}>
            <ButtonLink to="/members" quiet>
              Invite a relative
            </ButtonLink>
          </p>
        </>
      ) : (
        <form className={`${ui.stack} ${styles.formStart}`} onSubmit={submit} noValidate>
          <SelectField
            label="Who do you ask?"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            aria-describedby={send.problemId}
          >
            <option value="">Choose a member</option>
            {(members ?? []).map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </SelectField>
          {people.length > 0 && (
            <SelectField
              label="Whose recipe do you ask for?"
              hint="Only if you ask for the recipe of one person."
              value={personId}
              onChange={(event) => setPersonId(event.target.value)}
            >
              <option value="">No one person</option>
              {sorted.map((person) => (
                <option key={person.id} value={person.id}>
                  {[displayName(person), lifeYears(person)].filter(Boolean).join(", ")}
                </option>
              ))}
            </SelectField>
          )}
          <TextArea
            label="Your question"
            hint="For example “Do you have the recipe for the brown bread?” You can also send no question."
            rows={3}
            maxLength={1000}
            value={question}
            onChange={(event) => setQuestion(event.target.value)}
          />
          {send.message}
          <div className={ui.actions}>
            <Button type="submit" busy={send.busy}>
              {send.busy ? "Sending…" : "Send the question"}
            </Button>
            <ButtonLink to={home} plain>
              Go back, send nothing
            </ButtonLink>
          </div>
        </form>
      )}
    </div>
  );
}
