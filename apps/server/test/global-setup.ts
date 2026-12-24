import pg from "pg";
import { createDatabase } from "../src/db/client.ts";
import { ADMIN_DATABASE_URL, TEST_DATABASE_NAME, TEST_DATABASE_URL } from "./database.ts";

/** Makes an empty test database and applies all migrations to it. */
export default async function setup() {
  const admin = new pg.Client({ connectionString: ADMIN_DATABASE_URL });
  try {
    await admin.connect();
  } catch (cause) {
    throw new Error("The tests cannot connect to the database. Run `pnpm db:up` first.", { cause });
  }
  await admin.query(`drop database if exists ${TEST_DATABASE_NAME} with (force)`);
  await admin.query(`create database ${TEST_DATABASE_NAME}`);
  await admin.end();

  const database = createDatabase(TEST_DATABASE_URL);
  await database.migrate();
  await database.close();
}
