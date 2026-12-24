import {
  displayName,
  type RecipeFields,
  recipeFieldsSchema,
  recipeLines,
  type TreeData,
} from "@app/shared";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useGo } from "../../lib/route.tsx";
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
import { lifeYears } from "../people/words.ts";
import { dayWords } from "../stories/words.ts";
import styles from "./Recipes.module.css";
import type { RecipeView } from "./words.ts";

/** What the member types. The ingredients and the steps are text with one entry on each line. */
type Draft = {
  title: string;
  personId: string;
  serves: string;
  ingredients: string;
  steps: string;
  note: string;
};

/** The browser keeps the text that a member did not save, so a closed page loses nothing. */
const draftKey = (recipeId: string | null) => `recipe-draft:${recipeId ?? "new"}`;

function readDraft(recipeId: string | null): Draft | null {
  try {
    const kept = localStorage.getItem(draftKey(recipeId));
    return kept === null ? null : (JSON.parse(kept) as Draft);
  } catch {
    return null;
  }
}

function keepDraft(recipeId: string | null, draft: Draft | null) {
  try {
    if (draft === null) {
      localStorage.removeItem(draftKey(recipeId));
    } else {
      localStorage.setItem(draftKey(recipeId), JSON.stringify(draft));
    }
  } catch {
    // A browser that keeps nothing still lets the member write and save.
  }
}

/**
 * The form that adds a recipe or changes a recipe.
 * The member types one ingredient on each line and one step on each line.
 */
export function RecipeForm({
  recipe,
  ofPersonId,
  tree,
  backTo,
  onSave,
  onPutBack,
  onRemove,
  onRestore,
}: {
  /** The recipe to change. Null for a new recipe. */
  recipe: RecipeView | null;
  /** The person whose recipe a new recipe is from the start. */
  ofPersonId?: string | undefined;
  tree: TreeData;
  backTo: string;
  onSave(fields: RecipeFields): Promise<void>;
  onPutBack?: ((versionId: string) => Promise<void>) | undefined;
  onRemove?: (() => Promise<void>) | undefined;
  onRestore?: (() => Promise<void>) | undefined;
}) {
  const go = useGo();
  const recipeId = recipe?.id ?? null;
  const saved: Draft = useMemo(
    () => ({
      title: recipe?.title ?? "",
      personId: recipe?.personId ?? ofPersonId ?? "",
      serves: recipe?.serves ?? "",
      ingredients: recipe?.ingredients.join("\n") ?? "",
      // An empty line between the steps makes a long step easy to see.
      steps: recipe?.steps.join("\n\n") ?? "",
      note: recipe?.note ?? "",
    }),
    [recipe, ofPersonId],
  );
  // The form opens with the text that the member did not save, if the browser kept it.
  const [kept] = useState(() => readDraft(recipeId));
  const [draft, setDraft] = useState<Draft>(kept ?? saved);
  const [isKept, setIsKept] = useState(kept !== null);
  const [step, setStep] = useState<"form" | "sure" | "removed">("form");
  const save = useAction();
  const more = useAction();
  const set = (change: Partial<Draft>) => setDraft((old) => ({ ...old, ...change }));

  const isChanged = JSON.stringify(draft) !== JSON.stringify(saved);
  useEffect(() => {
    const timer = setTimeout(() => keepDraft(recipeId, isChanged ? draft : null), 400);
    return () => clearTimeout(timer);
  }, [draft, isChanged, recipeId]);

  const sorted = useMemo(
    () => [...tree.people].sort((a, b) => displayName(a).localeCompare(displayName(b))),
    [tree.people],
  );
  // The person of a recipe stays in the list after a member removes the person from the tree.
  const isGone = draft.personId !== "" && !tree.people.some((one) => one.id === draft.personId);

  function submit(event: FormEvent) {
    event.preventDefault();
    void save.run(async () => {
      const fields = recipeFieldsSchema.safeParse({
        title: draft.title,
        personId: draft.personId === "" ? null : draft.personId,
        serves: draft.serves,
        ingredients: recipeLines(draft.ingredients),
        steps: recipeLines(draft.steps),
        note: draft.note,
      });
      if (!fields.success) {
        throw new Error(fields.error.issues[0]?.message ?? "Check the recipe.");
      }
      await onSave(fields.data);
      keepDraft(recipeId, null);
      return undefined;
    });
  }

  if (step === "removed" && recipe !== null) {
    return (
      <div className={ui.narrow}>
        <PageTitle>The recipe is removed</PageTitle>
        <p className={ui.pageText}>
          “{recipe.title}” is not with the recipes of the family now. You can put it back from this
          page.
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
              Put the recipe back
            </Button>
            <ButtonLink to="/recipes" plain>
              Go to the recipes
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={ui.narrow}>
      <PageTitle>{recipe === null ? "Add a recipe" : "Change the recipe"}</PageTitle>
      <p className={ui.pageText}>
        {recipe === null
          ? "Write the recipe as the family makes it. After you save, you can add a photo of the recipe on paper."
          : "Change the recipe, then save. The site keeps the recipe as it was."}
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
            {recipe === null ? "Start with an empty page" : "Start from the saved recipe"}
          </Button>
        </p>
      )}

      <form className={`${ui.stack} ${styles.formStart}`} onSubmit={submit} noValidate>
        <Field
          label="Name of the recipe"
          value={draft.title}
          onChange={(event) => set({ title: event.target.value })}
          maxLength={160}
          autoComplete="off"
          aria-describedby={save.problemId}
        />
        {(tree.people.length > 0 || isGone) && (
          <SelectField
            label="Whose recipe is it?"
            hint="The recipe then shows on the page of that person."
            value={draft.personId}
            onChange={(event) => set({ personId: event.target.value })}
          >
            <option value="">No one person</option>
            {isGone && <option value={draft.personId}>A person who is not on the tree now</option>}
            {sorted.map((person) => (
              <option key={person.id} value={person.id}>
                {[displayName(person), lifeYears(person)].filter(Boolean).join(", ")}
              </option>
            ))}
          </SelectField>
        )}
        <Field
          label="How much does it make?"
          hint="For example “One loaf” or “Dinner for 6”. You can leave this empty."
          value={draft.serves}
          onChange={(event) => set({ serves: event.target.value })}
          maxLength={60}
          autoComplete="off"
        />
        <TextArea
          label="Ingredients"
          hint="One ingredient on each line."
          className={styles.writing}
          rows={8}
          value={draft.ingredients}
          onChange={(event) => set({ ingredients: event.target.value })}
        />
        <TextArea
          label="Steps"
          hint="One step on each line. The site gives each step its number."
          className={styles.writing}
          rows={10}
          value={draft.steps}
          onChange={(event) => set({ steps: event.target.value })}
        />
        <TextArea
          label="About the recipe"
          hint="Where it comes from, and when the family makes it. You can leave this empty."
          className={styles.writing}
          rows={4}
          maxLength={2000}
          value={draft.note}
          onChange={(event) => set({ note: event.target.value })}
        />

        {save.message}
        <div className={ui.actions}>
          <Button type="submit" busy={save.busy}>
            {recipe === null ? "Save the recipe" : "Save the changes"}
          </Button>
          <Button
            plain
            onClick={() => {
              keepDraft(recipeId, null);
              go(backTo);
            }}
          >
            Go back, change nothing
          </Button>
        </div>
      </form>

      {recipe !== null && recipe.versions.length > 0 && onPutBack !== undefined && (
        <Section title="Earlier versions">
          <p className={ui.text}>
            The site keeps the recipe as it was before each change. When you put a version back, the
            recipe of today becomes an earlier version.
          </p>
          <ul>
            {recipe.versions.map((version) => (
              <li key={version.id} className={styles.linkRow}>
                <span>
                  {version.writtenByName ?? "A member"} wrote this version on{" "}
                  {dayWords(version.writtenAt)}
                  {version.title !== recipe.title && `, with the name “${version.title}”`}
                </span>
                <Button
                  plain
                  onClick={() =>
                    void more.run(async () => {
                      await onPutBack(version.id);
                      keepDraft(recipeId, null);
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

      {recipe !== null && onRemove !== undefined && (
        <Section title="Remove the recipe">
          <div className={ui.stack}>
            <p className={ui.text}>This removes the recipe from the recipes of the family.</p>
            {step === "sure" ? (
              <>
                {more.message}
                <div className={ui.actions}>
                  <Button
                    busy={more.busy}
                    onClick={() =>
                      void more.run(async () => {
                        await onRemove();
                        keepDraft(recipeId, null);
                        setStep("removed");
                        return undefined;
                      })
                    }
                  >
                    Yes, remove the recipe
                  </Button>
                  <Button plain onClick={() => setStep("form")}>
                    Keep the recipe
                  </Button>
                </div>
              </>
            ) : (
              <Button quiet onClick={() => setStep("sure")}>
                Remove the recipe
              </Button>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}
