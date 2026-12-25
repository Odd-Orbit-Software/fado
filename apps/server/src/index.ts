import { buildApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createDatabase } from "./db/client.ts";
import { startReminders } from "./features/events/reminders.ts";
import { needsSetup } from "./features/setup/router.ts";
import { createMailDresser } from "./mail/dress.ts";
import { createSmtpMailer } from "./mail/mailer.ts";
import { newToken } from "./security/tokens.ts";

const config = loadConfig();
const database = createDatabase(config.databaseUrl);

await database.migrate();

// An install with no accounts gets a setup link. Only a person who can read the server log has it.
const setupToken = (await needsSetup(database.db)) ? newToken().token : null;

const mailer = createSmtpMailer(config.smtp, createMailDresser({ config, db: database.db }));
const app = await buildApp({ config, db: database.db, mailer, setupToken });

const stopReminders = startReminders({ config, db: database.db, mailer }, (error) =>
  app.log.error({ err: error }, "The reminders for the events failed"),
);

async function stop(signal: string) {
  app.log.info(`Received ${signal}. The server stops.`);
  stopReminders();
  await app.close();
  await database.close();
  process.exit(0);
}

process.on("SIGTERM", () => void stop("SIGTERM"));
process.on("SIGINT", () => void stop("SIGINT"));

await app.listen({ host: config.host, port: config.port });

if (setupToken !== null) {
  app.log.info(
    `This site has no accounts. To set it up, open ${config.publicUrl}/setup#token=${setupToken}`,
  );
}
