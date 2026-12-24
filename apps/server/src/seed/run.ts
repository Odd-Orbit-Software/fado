/**
 * Fills an empty development database with a family that does not exist.
 * Run it with `pnpm --filter @app/server db:seed`.
 */
import { count } from "drizzle-orm";
import { loadConfig } from "../config.ts";
import { createDatabase } from "../db/client.ts";
import { account, family, parentLink, partnership, person } from "../db/schema.ts";
import { makeSeedFamily } from "./family.ts";

const DEV_ACCOUNT = { email: "dev@example.com", name: "Dev Member" };

const config = loadConfig();
if (config.env === "production") {
  throw new Error("The seed is for development. It does not run in production.");
}
const database = createDatabase(config.databaseUrl);
await database.migrate();

try {
  const [people] = await database.db.select({ total: count() }).from(person);
  if ((people?.total ?? 0) > 0) {
    throw new Error("The tree already has people. The seed needs an empty tree.");
  }
  const seed = makeSeedFamily();
  await database.db.transaction(async (tx) => {
    await tx
      .insert(family)
      .values({ name: seed.familyName, setupCompletedAt: new Date() })
      .onConflictDoNothing();
    await tx.insert(person).values(seed.people.map(({ generation: _generation, ...row }) => row));
    await tx.insert(parentLink).values(seed.parentLinks);
    await tx.insert(partnership).values(seed.partnerships);

    // The development account is a person of the fourth generation, so the tree has relatives in each direction.
    const me = seed.people.find((row) => row.generation === 3 && row.isLiving);
    await tx
      .insert(account)
      .values({ ...DEV_ACCOUNT, role: "admin", personId: me?.id ?? null })
      .onConflictDoNothing();
  });
  console.log(`Added ${seed.people.length} people of ${seed.familyName}.`);
  console.log(`To sign in, ask for a link for ${DEV_ACCOUNT.email}. The mail catcher shows it.`);
} finally {
  await database.close();
}
