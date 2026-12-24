import { displayName, type TreePerson } from "@app/shared";
import { type FormEvent, useState } from "react";
import {
  Button,
  ButtonLink,
  Field,
  PageTitle,
  SelectField,
  TextArea,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import { firstName } from "../people/words.ts";

/** What a member asks a second member about a person of the tree. */
export type StoryQuestion = { toAccountId: string; year: number | null; question: string };

/**
 * Asks a member for a story of a person. The member who gets the question gets an email
 * with a link to the form for a story.
 */
export function AskPage({
  person,
  year: startYear,
  members,
  onAsk,
}: {
  person: TreePerson;
  /** The year of the ring that the member came from. Null for no year. */
  year: number | null;
  /** The other members of the site. Null while the server has not answered. */
  members: readonly { id: string; name: string }[] | null;
  /** Sends the question. Gives the name of the member who gets it. */
  onAsk(question: StoryQuestion): Promise<string>;
}) {
  const first = firstName(person);
  const home = `/person/${person.id}`;
  const [to, setTo] = useState("");
  const [year, setYear] = useState(startYear === null ? "" : String(startYear));
  const [question, setQuestion] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const send = useAction();

  function submit(event: FormEvent) {
    event.preventDefault();
    void send.run(async () => {
      if (to === "") {
        throw new Error("Choose the member who gets your question.");
      }
      const typed = year.trim();
      if (typed !== "" && !/^\d{4}$/.test(typed)) {
        throw new Error("Type the year with four digits, for example 1958.");
      }
      setSentTo(
        await onAsk({ toAccountId: to, year: typed === "" ? null : Number(typed), question }),
      );
      return undefined;
    });
  }

  if (sentTo !== null) {
    return (
      <div className={ui.narrow}>
        <PageTitle>Your question is on its way</PageTitle>
        <p className={ui.pageText}>
          {sentTo} gets an email with your question and a link to write the story. The story shows
          on the page of {first} when it is there.
        </p>
        <div className={ui.actions} style={{ marginTop: "1.5rem" }}>
          <ButtonLink to={home} quiet>
            Go back to {first}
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
      <PageTitle>Ask for a story of {first}</PageTitle>
      <p className={ui.pageText}>
        A relative possibly remembers what you do not know. The site sends your question by email,
        with a link to write the story of {displayName(person)}.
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
        <form className={ui.stack} onSubmit={submit} noValidate style={{ marginTop: "1.75rem" }}>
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
          <Field
            label="The year of the story"
            hint="Only if you ask about one year."
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            value={year}
            onChange={(event) => setYear(event.target.value)}
          />
          <TextArea
            label="Your question"
            hint={`For example “What was the wedding like?” You can also send no question.`}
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
