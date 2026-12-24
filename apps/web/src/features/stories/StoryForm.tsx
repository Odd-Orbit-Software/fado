import {
  buildKinGraph,
  displayName,
  findNames,
  lifeOf,
  type StoryFields,
  storyFieldsSchema,
  storyParagraphs,
  type TreeData,
  type TreePerson,
} from "@app/shared";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useGo } from "../../lib/route.tsx";
import { DateFields, toDate, toParts } from "../../ui/DateFields.tsx";
import { TrunkMark } from "../../ui/Trunk.tsx";
import {
  Button,
  ButtonLink,
  Field,
  PageTitle,
  Section,
  SelectField,
  TextArea,
  uiStyles as ui,
  useAction,
} from "../../ui/ui.tsx";
import { dayOf, kinWords, lifeYears } from "../people/words.ts";
import styles from "./Stories.module.css";
import { dayWords, type StoryView } from "./words.ts";

type Draft = Pick<StoryFields, "title" | "body" | "mentions" | "alsoPeople" | "ignoredNames"> & {
  when: ReturnType<typeof toParts>;
};

/** The browser keeps the text that a member did not save, so a closed page loses nothing. */
const draftKey = (storyId: string | null) => `story-draft:${storyId ?? "new"}`;

function readDraft(storyId: string | null): Draft | null {
  try {
    const kept = localStorage.getItem(draftKey(storyId));
    return kept === null ? null : (JSON.parse(kept) as Draft);
  } catch {
    return null;
  }
}

function keepDraft(storyId: string | null, draft: Draft | null) {
  try {
    if (draft === null) {
      localStorage.removeItem(draftKey(storyId));
    } else {
      localStorage.setItem(draftKey(storyId), JSON.stringify(draft));
    }
  } catch {
    // A browser that keeps nothing still lets the member write and save.
  }
}

/** True when the name is in the text as whole words. */
const isInText = (body: string, name: string) =>
  storyParagraphs(body, [{ name, personId: "x" }]).some((one) => one.people.length > 0);

/**
 * The form that writes a story or changes a story. The text is plain.
 * The form finds the names of people on the tree in the text and asks who each person is.
 * It makes a link only after the member answers.
 */
export function StoryForm({
  story,
  withPersonId,
  withYear,
  tree,
  viewerPersonId,
  now,
  backTo,
  onSave,
  onPutBack,
  onRemove,
  onRestore,
}: {
  /** The story to change. Null for a new story. */
  story: StoryView | null;
  /** A person who is in a new story from the start. */
  withPersonId?: string | undefined;
  /** The year of a new story from the start, for example "1958". */
  withYear?: string | undefined;
  tree: TreeData;
  viewerPersonId: string | null;
  now: Date;
  backTo: string;
  onSave(fields: StoryFields): Promise<void>;
  onPutBack?: ((versionId: string) => Promise<void>) | undefined;
  onRemove?: (() => Promise<void>) | undefined;
  onRestore?: (() => Promise<void>) | undefined;
}) {
  const go = useGo();
  const storyId = story?.id ?? null;
  const saved: Draft = useMemo(
    () => ({
      title: story?.title ?? "",
      when: toParts(story?.date ?? withYear ?? null),
      body: story?.body ?? "",
      mentions: story?.mentions ?? [],
      alsoPeople: story?.alsoPeople ?? (withPersonId === undefined ? [] : [withPersonId]),
      ignoredNames: story?.ignoredNames ?? [],
    }),
    [story, withPersonId, withYear],
  );
  // The form opens with the text that the member did not save, if the browser kept it.
  const [kept] = useState(() => readDraft(storyId));
  const [draft, setDraft] = useState<Draft>(kept ?? saved);
  const [isKept, setIsKept] = useState(kept !== null);
  const [step, setStep] = useState<"form" | "sure" | "removed">("form");
  const [addId, setAddId] = useState("");
  const [addName, setAddName] = useState("");
  const save = useAction();
  const add = useAction();
  const more = useAction();
  const set = (change: Partial<Draft>) => setDraft((old) => ({ ...old, ...change }));

  const isChanged = JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    const timer = setTimeout(() => keepDraft(storyId, isChanged ? draft : null), 400);
    return () => clearTimeout(timer);
  }, [draft, isChanged, storyId]);

  // The questions wait until the member stops typing, so a name that is not complete gets no question.
  const [quietBody, setQuietBody] = useState(draft.body);
  useEffect(() => {
    const timer = setTimeout(() => setQuietBody(draft.body), 500);
    return () => clearTimeout(timer);
  }, [draft.body]);

  const today = dayOf(now);
  // While the member types the year, the date is not complete. The questions then use no date.
  const date = useMemo(() => {
    try {
      return toDate(draft.when, "story");
    } catch {
      return null;
    }
  }, [draft.when]);
  // “Mam” and “my brother” are relatives of the member who wrote the story first.
  const writerId = story === null ? viewerPersonId : story.createdByPersonId;
  const graph = useMemo(() => buildKinGraph(tree), [tree]);
  const byId = useMemo(() => new Map(tree.people.map((one) => [one.id, one])), [tree]);
  const questions = useMemo(
    () =>
      findNames(
        {
          body: quietBody,
          mentions: draft.mentions,
          alsoPeople: draft.alsoPeople,
          ignoredNames: draft.ignoredNames,
          date,
        },
        tree,
        writerId,
      ),
    [quietBody, draft.mentions, draft.alsoPeople, draft.ignoredNames, date, tree, writerId],
  );
  // “Mam” and “mam” are one word in the list of ignored words.
  const ignoredWords = draft.ignoredNames.filter(
    (name, at, all) => all.findIndex((one) => one.toLowerCase() === name.toLowerCase()) === at,
  );
  // A link stays only while its name is in the text.
  const links = draft.mentions.filter((one) => isInText(draft.body, one.name));
  const sorted = useMemo(
    () => [...tree.people].sort((a, b) => displayName(a).localeCompare(displayName(b))),
    [tree.people],
  );
  const about = (person: TreePerson) =>
    [lifeYears(person), kinWords(graph, viewerPersonId, person) ?? ""]
      .filter((part) => part !== "")
      .join(". ");

  /** Links a name to a person. More than one name is “Mam” and “mam”: one answer is for the two. */
  function link(names: readonly string[], personId: string) {
    set({
      mentions: [
        ...draft.mentions.filter((one) => !names.includes(one.name)),
        ...names.map((name) => ({ name, personId })),
      ],
      alsoPeople: draft.alsoPeople.filter((id) => id !== personId),
    });
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void save.run(async () => {
      // The form checks the words of the member. The server checks all of the story.
      const words = storyFieldsSchema.pick({ title: true, date: true, body: true }).safeParse({
        title: draft.title,
        date: toDate(draft.when, "story"),
        body: draft.body,
      });
      if (!words.success) {
        throw new Error(words.error.issues[0]?.message ?? "Check the story.");
      }
      await onSave({
        ...words.data,
        mentions: links,
        alsoPeople: draft.alsoPeople.filter((id) => !links.some((one) => one.personId === id)),
        ignoredNames: draft.ignoredNames,
      });
      keepDraft(storyId, null);
      return undefined;
    });
  }

  function addPerson() {
    void add.run(async () => {
      const name = addName.trim();
      if (addId === "") {
        throw new Error("Choose a person.");
      }
      if (name !== "" && !isInText(draft.body, name)) {
        throw new Error(
          `“${name}” is not in the text. Write the name as it is in the text, or leave this field empty.`,
        );
      }
      if (name === "") {
        set({ alsoPeople: [...draft.alsoPeople.filter((id) => id !== addId), addId] });
      } else {
        link([name], addId);
      }
      setAddId("");
      setAddName("");
      return undefined;
    });
  }

  if (step === "removed" && story !== null) {
    return (
      <div className={ui.narrow}>
        <PageTitle>The story is removed</PageTitle>
        <p className={ui.pageText}>
          “{story.title}” is not in the family history now. You can put it back from this page.
        </p>
        <div className={`${ui.stack} ${styles.formStart}`}>
          {more.message}
          <div className={ui.actions}>
            <Button
              quiet
              busy={more.busy}
              onClick={() =>
                void more.run(async () => {
                  await onRestore?.();
                  return undefined;
                })
              }
            >
              Put the story back
            </Button>
            <ButtonLink to="/stories" plain>
              Go to the stories
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>{story === null ? "Write a story" : "Change the story"}</PageTitle>
      <p className={ui.pageText}>
        {story === null
          ? "Write what you remember. A short story is enough, and you can change it later."
          : "Change the story, then save. The site keeps the story as it was."}
      </p>
      {isKept && (
        <p className={`${ui.pageText} ${styles.kept}`}>
          This is the text that you did not save.{" "}
          <Button
            plain
            onClick={() => {
              setDraft(saved);
              setIsKept(false);
            }}
          >
            {story === null ? "Start with an empty page" : "Start from the saved story"}
          </Button>
        </p>
      )}

      <form className={`${ui.stack} ${styles.formStart}`} onSubmit={submit} noValidate>
        <Field
          label="Title"
          value={draft.title}
          onChange={(event) => set({ title: event.target.value })}
          maxLength={160}
          autoComplete="off"
        />
        <DateFields
          legend="When did it happen?"
          hint="You can leave this empty. The year alone is enough."
          value={draft.when}
          onChange={(when) => set({ when })}
        />
        <TextArea
          label="The story"
          hint="An empty line starts a new paragraph."
          className={styles.writing}
          rows={10}
          value={draft.body}
          onChange={(event) => set({ body: event.target.value })}
          aria-describedby={save.problemId}
        />

        <div className={styles.names}>
          <h2 className={ui.sectionTitle}>People in this story</h2>
          <p className={ui.text}>
            The site finds the names of people on the tree in your text.
            {writerId !== null && " It also finds words such as “Mam”, “Grandad” and “my brother”."}{" "}
            It makes a link only after you say who the person is.
          </p>

          {questions.map((question) => (
            <fieldset key={question.name} className={styles.question}>
              <legend>Who is “{question.name}”?</legend>
              {question.isKin && story !== null && writerId !== viewerPersonId && (
                <p className={styles.questionNote}>
                  {story.createdByName ?? "A different member"} wrote this story. These are the
                  relatives of that member.
                </p>
              )}
              <ul>
                {question.people.flatMap((id) => {
                  const person = byId.get(id);
                  return person === undefined
                    ? []
                    : [
                        <li key={id} className={styles.candidate}>
                          <TrunkMark of={{ id, rings: lifeOf(person, today)?.rings ?? 1 }} />
                          <span className={styles.candidateWords}>
                            <b className={styles.candidateName}>{displayName(person)}</b>
                            <span className={styles.candidateLine}>{about(person)}</span>
                          </span>
                          <Button
                            quiet
                            aria-label={`“${question.name}” is ${displayName(person)}`}
                            onClick={() => link([question.name, ...question.otherNames], id)}
                          >
                            This person
                          </Button>
                        </li>,
                      ];
                })}
              </ul>
              <Button
                plain
                onClick={() =>
                  set({
                    ignoredNames: [...draft.ignoredNames, question.name, ...question.otherNames],
                  })
                }
              >
                {question.people.length === 1 ? "Not this person" : "None of these"}
              </Button>
            </fieldset>
          ))}

          {(links.length > 0 || draft.alsoPeople.length > 0) && (
            <ul className={styles.links}>
              {links.map((one) => (
                <li key={one.name}>
                  <span>
                    “{one.name}” is{" "}
                    <b>
                      {displayNameOf(byId.get(one.personId)) ??
                        "a person who is not on the tree now"}
                    </b>
                  </span>
                  <Button
                    plain
                    onClick={() =>
                      set({ mentions: draft.mentions.filter((old) => old.name !== one.name) })
                    }
                  >
                    Remove the link
                  </Button>
                </li>
              ))}
              {draft.alsoPeople
                .filter((id) => !links.some((one) => one.personId === id))
                .map((id) => (
                  <li key={id}>
                    <span>
                      <b>{displayNameOf(byId.get(id)) ?? "A person who is not on the tree now"}</b>{" "}
                      is in the story
                    </span>
                    <Button
                      plain
                      onClick={() =>
                        set({ alsoPeople: draft.alsoPeople.filter((old) => old !== id) })
                      }
                    >
                      Remove
                    </Button>
                  </li>
                ))}
            </ul>
          )}

          {draft.ignoredNames.length > 0 && (
            <p className={ui.note}>
              The site does not ask about: {ignoredWords.join(", ")}.{" "}
              <Button plain onClick={() => set({ ignoredNames: [] })}>
                Ask again
              </Button>
            </p>
          )}

          {tree.people.length > 0 && (
            <div className={`${ui.stack} ${styles.addPerson}`}>
              <SelectField
                label="Add a person"
                hint="For a person that the site did not find."
                value={addId}
                onChange={(event) => setAddId(event.target.value)}
              >
                <option value="">Choose a person</option>
                {sorted.map((person) => (
                  <option key={person.id} value={person.id}>
                    {[displayName(person), lifeYears(person)].filter(Boolean).join(", ")}
                  </option>
                ))}
              </SelectField>
              {addId !== "" && (
                <Field
                  label="The name in the text"
                  hint="For example “Granny”. Leave it empty if the text does not name the person."
                  value={addName}
                  onChange={(event) => setAddName(event.target.value)}
                  maxLength={80}
                  autoComplete="off"
                  aria-describedby={add.problemId}
                />
              )}
              {add.message}
              {addId !== "" && (
                <Button quiet onClick={addPerson}>
                  Add the person
                </Button>
              )}
            </div>
          )}
        </div>

        {save.message}
        <div className={ui.actions}>
          <Button type="submit" busy={save.busy}>
            {story === null ? "Save the story" : "Save the changes"}
          </Button>
          <Button
            plain
            onClick={() => {
              keepDraft(storyId, null);
              go(backTo);
            }}
          >
            Go back, change nothing
          </Button>
        </div>
      </form>

      {story !== null && story.versions.length > 0 && onPutBack !== undefined && (
        <Section title="Earlier versions">
          <p className={ui.text}>
            The site keeps the story as it was before each change. When you put a version back, the
            story of today becomes an earlier version.
          </p>
          <ul className={styles.links}>
            {story.versions.map((version) => (
              <li key={version.id}>
                <span>
                  {version.writtenByName ?? "A member"} wrote this version on{" "}
                  {dayWords(version.writtenAt)}
                  {version.title !== story.title && `, with the title “${version.title}”`}
                </span>
                <Button
                  plain
                  onClick={() =>
                    void more.run(async () => {
                      await onPutBack(version.id);
                      keepDraft(storyId, null);
                      return undefined;
                    })
                  }
                >
                  Put this version back
                </Button>
              </li>
            ))}
          </ul>
          {step === "form" && more.message}
        </Section>
      )}

      {story !== null && onRemove !== undefined && (
        <Section title="Remove the story">
          <div className={ui.stack}>
            <p className={ui.text}>This removes the story from the family history.</p>
            {step === "sure" ? (
              <>
                {more.message}
                <div className={ui.actions}>
                  <Button
                    busy={more.busy}
                    onClick={() =>
                      void more.run(async () => {
                        await onRemove();
                        keepDraft(storyId, null);
                        setStep("removed");
                        return undefined;
                      })
                    }
                  >
                    Yes, remove the story
                  </Button>
                  <Button plain onClick={() => setStep("form")}>
                    Keep the story
                  </Button>
                </div>
              </>
            ) : (
              <Button quiet onClick={() => setStep("sure")}>
                Remove the story
              </Button>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}

const displayNameOf = (person: TreePerson | undefined) =>
  person === undefined ? null : displayName(person);
