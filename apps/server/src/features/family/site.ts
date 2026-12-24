import type { Database } from "../../db/client.ts";
import { family } from "../../db/schema.ts";

/** The name of the site for emails. An install with no family yet uses a plain name. */
export async function getSiteName(db: Database) {
  const [row] = await db.select({ name: family.name }).from(family).limit(1);
  return row?.name ?? "the family site";
}
