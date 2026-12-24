import type { Day, TreePerson } from "@app/shared";
import { PageLink } from "../../lib/route.tsx";
import { ButtonLink, PageTitle, uiStyles as ui } from "../../ui/ui.tsx";
import { PersonRow } from "../people/PersonRow.tsx";
import { lifeYears } from "../people/words.ts";
import styles from "./Recipes.module.css";
import { byCook, makesWords, type RecipeSummary } from "./words.ts";

/** One recipe in a list: the name, the start of the ingredients and one line about it. */
export function RecipeRow({ recipe }: { recipe: RecipeSummary }) {
  const line = [
    makesWords(recipe.serves),
    recipe.createdByName !== null ? `${recipe.createdByName} added it` : "",
  ].filter((part) => part !== "");
  return (
    <PageLink to={`/recipes/${recipe.id}`} className={styles.recipe} mark={false}>
      <b className={styles.recipeTitle}>{recipe.title}</b>
      <span className={styles.excerpt}>{recipe.excerpt}</span>
      {line.length > 0 && <span className={styles.recipeLine}>{line.join(". ")}.</span>}
    </PageLink>
  );
}

/** The recipes of the family. Each recipe is below the person whose recipe it is, the oldest person first. */
export function RecipesPage({
  recipes,
  people,
  today,
}: {
  recipes: readonly RecipeSummary[];
  people: readonly TreePerson[];
  today: Day;
}) {
  const groups = byCook(recipes, people);
  const hasPeople = groups.some((group) => group.person !== null);

  return (
    <div className={styles.page}>
      <div className={ui.narrow}>
        <PageTitle>Recipes</PageTitle>
        <p className={ui.pageText}>
          {recipes.length === 0
            ? "The family has no recipes yet. Add what the family cooks: the bread of a grandmother, the dinner of each Sunday. A photo of the recipe on paper is a good start."
            : `${recipes.length === 1 ? "1 recipe" : `${recipes.length} recipes`}${hasPeople ? ", below the person whose recipes they are" : ""}. Each member can add a recipe and can change each recipe.`}
        </p>
        <p className={ui.pageText}>
          <PageLink className={ui.plain} to="/stories" mark={false}>
            Show the stories of the family
          </PageLink>
        </p>
        <p className={`${ui.actions} ${styles.write}`}>
          <ButtonLink to="/recipes/new">Add a recipe</ButtonLink>
          <ButtonLink to="/recipes/ask" plain>
            Ask a member for a recipe
          </ButtonLink>
        </p>
      </div>

      <ol className={styles.cooks}>
        {groups.map(({ person, recipes: ofCook }) => (
          <li key={person?.id ?? "none"} className={styles.cook}>
            <h2 className={person === null ? styles.noCook : styles.cookName}>
              {person === null ? (
                hasPeople ? (
                  "Recipes of the family"
                ) : (
                  "All the recipes"
                )
              ) : (
                <PersonRow person={person} today={today} text={lifeYears(person)} />
              )}
            </h2>
            <ul className={styles.ofCook}>
              {ofCook.map((recipe) => (
                <li key={recipe.id}>
                  <RecipeRow recipe={recipe} />
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </div>
  );
}
