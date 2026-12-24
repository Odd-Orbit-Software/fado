import { addDays, daysBetween } from "@app/shared";
import { and, eq, gt, isNull, lte } from "drizzle-orm";
import { account, event, eventAnswer } from "../../db/schema.ts";
import { reminderEventMail } from "../../mail/templates.ts";
import type { Services } from "../../trpc/trpc.ts";
import { sendDigest } from "../digest/digest.ts";
import { getSiteName } from "../family/site.ts";
import { eventUrls } from "./router.ts";

/** The server reminds the family this number of days before an event. */
export const REMINDER_DAYS = 2;
/** The server sends no reminder before this hour, on the clock of the server (UTC in the container). */
const FIRST_HOUR = 8;

const dayOf = (now: Date) => now.toISOString().slice(0, 10);

/**
 * Sends one reminder for each event that comes in the next two days.
 * A member who said "I cannot come" gets no reminder, and a member who stopped the emails gets none.
 * An event that a member added in the last three days before it gets no reminder: the family just read about it.
 * Gives the number of events that got a reminder.
 */
export async function sendReminders(
  { db, mailer, config }: Pick<Services, "db" | "mailer" | "config">,
  now = new Date(),
) {
  if (now.getUTCHours() < FIRST_HOUR) {
    return 0;
  }
  const today = dayOf(now);
  const due = await db
    .select()
    .from(event)
    .where(
      and(
        isNull(event.removedAt),
        isNull(event.reminderSentAt),
        gt(event.date, today),
        lte(event.date, addDays(today, REMINDER_DAYS)),
      ),
    );
  let sent = 0;
  for (const row of due) {
    // The mark comes first, so a second server process does not send the reminder again.
    const marked = await db
      .update(event)
      .set({ reminderSentAt: now })
      .where(and(eq(event.id, row.id), isNull(event.reminderSentAt)))
      .returning({ id: event.id });
    const isNew = daysBetween(dayOf(row.createdAt), row.date) <= REMINDER_DAYS + 1;
    if (marked.length === 0 || isNew) {
      continue;
    }
    const siteName = await getSiteName(db);
    const members = await db
      .select({ email: account.email, going: eventAnswer.going })
      .from(account)
      .leftJoin(
        eventAnswer,
        and(eq(eventAnswer.accountId, account.id), eq(eventAnswer.eventId, row.id)),
      )
      .where(eq(account.eventMail, true));
    for (const member of members) {
      if (member.going === false) {
        continue;
      }
      await mailer.send(
        reminderEventMail({
          to: member.email,
          siteName,
          event: {
            title: row.title,
            date: row.date,
            time: row.time,
            place: row.place,
            details: row.details,
          },
          days: daysBetween(today, row.date),
          ...eventUrls(config.publicUrl, row.id),
        }),
      );
    }
    sent += 1;
  }
  return sent;
}

/**
 * Looks for reminders and for the weekly email to send when the server starts and then
 * one time each hour. Gives a function that stops it.
 */
export function startReminders(
  services: Pick<Services, "db" | "mailer" | "config">,
  onProblem: (error: unknown) => void,
) {
  const run = () =>
    void sendReminders(services)
      .then(() => sendDigest(services))
      .catch(onProblem);
  run();
  const timer = setInterval(run, 60 * 60 * 1000);
  return () => clearInterval(timer);
}
