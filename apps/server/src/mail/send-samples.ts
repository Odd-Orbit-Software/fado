// Sends one example of each email of the site, with the look of this family.
// Use it to see the emails in the mail server of the developer:
//   pnpm --filter @app/server mail:samples you@example.com
import { loadConfig } from "../config.ts";
import { createDatabase } from "../db/client.ts";
import { family } from "../db/schema.ts";
import { createMailDresser } from "./dress.ts";
import { createSmtpMailer } from "./mailer.ts";
import { sampleMails } from "./samples.ts";

const to = process.argv[2];
if (to === undefined || !to.includes("@")) {
  console.error("Give the address that gets the emails: pnpm mail:samples you@example.com");
  process.exit(1);
}
const config = loadConfig();
const database = createDatabase(config.databaseUrl);
const [row] = await database.db.select({ name: family.name }).from(family).limit(1);
const mailer = createSmtpMailer(config.smtp, createMailDresser({ config, db: database.db }));
const mails = sampleMails(to, row?.name ?? "The Sample Family", config.publicUrl);
for (const mail of mails) {
  await mailer.send(mail);
}
console.log(`Sent ${mails.length} emails to ${to} through ${config.smtp.host}.`);
await database.close();
