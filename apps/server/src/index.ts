import { buildApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { createDatabase } from "./db/client.ts";
import { needsSetup } from "./features/setup/router.ts";
import { createSmtpMailer } from "./mail/mailer.ts";
import { newToken } from "./security/tokens.ts";

const config = loadConfig();
const database = createDatabase(config.databaseUrl);

await database.migrate();

// An install with no accounts gets a setup link. Only a person who can read the server log has it.
const setupToken = (await needsSetup(database.db)) ? newToken().token : null;

const app = await buildApp({
  config,
  db: database.db,
  mailer: createSmtpMailer(config.smtp),
  setupToken,
});

async function stop(signal: string) {
  app.log.info(`Received ${signal}. The server stops.`);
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
