import { type Day, displayName, lifeOf, type TreePerson } from "@app/shared";
import { PageLink } from "../../lib/route.tsx";
import { TrunkMark } from "../../ui/Trunk.tsx";
import styles from "./People.module.css";

/**
 * One person in a list: the small trunk, the name and one line of text. The row is a link to the page of the person.
 * `inYear` shows the trunk as it was in that year.
 */
export function PersonRow({
  person,
  text,
  today,
  inYear,
}: {
  person: TreePerson;
  text: string;
  today: Day;
  inYear?: number | undefined;
}) {
  const life = lifeOf(person, today);
  return (
    <PageLink to={`/person/${person.id}`} className={styles.row} mark={false}>
      <TrunkMark
        of={{ id: person.id, rings: life?.rings ?? 1 }}
        shown={life !== null && inYear !== undefined ? inYear - life.birthYear : undefined}
      />
      <span className={styles.rowWords}>
        <b>{displayName(person)}</b>
        {text !== "" && <span>{text}</span>}
      </span>
    </PageLink>
  );
}
