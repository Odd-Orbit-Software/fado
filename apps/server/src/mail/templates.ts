import { type EventFields, eventWhenWords, INVITE_DAYS, LOGIN_LINK_MINUTES } from "@app/shared";
import type { Mail } from "./mailer.ts";

function escapeHtml(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/** Builds the two forms of an email from the same lines. A line that is a link becomes a link. */
function buildMail(to: string, subject: string, lines: string[]): Mail {
  const html = lines
    .map((line) => {
      const safe = escapeHtml(line);
      return line.startsWith("http") ? `<p><a href="${safe}">${safe}</a></p>` : `<p>${safe}</p>`;
    })
    .join("\n");
  return { to, subject, text: `${lines.join("\n\n")}\n`, html };
}

export function loginLinkMail(input: { to: string; siteName: string; url: string }): Mail {
  return buildMail(input.to, `Your sign-in link for ${input.siteName}`, [
    "Hello,",
    `Use this link to sign in to ${input.siteName}:`,
    input.url,
    `The link works one time, for ${LOGIN_LINK_MINUTES} minutes.`,
    "If you did not ask for this link, you can ignore this email.",
  ]);
}

export function newEmailMail(input: { to: string; siteName: string; url: string }): Mail {
  return buildMail(input.to, `Confirm your new email address for ${input.siteName}`, [
    "Hello,",
    `You asked to use this email address for ${input.siteName}. Use this link to confirm it:`,
    input.url,
    `The link works one time, for ${LOGIN_LINK_MINUTES} minutes. Your old address stays until you use the link.`,
    "If you did not ask for this, you can ignore this email.",
  ]);
}

export function emailChangedMail(input: { to: string; siteName: string; newEmail: string }): Mail {
  return buildMail(input.to, `Your email address for ${input.siteName} changed`, [
    "Hello,",
    `The email address of your account on ${input.siteName} is now ${input.newEmail}.`,
    "The site does not send emails to this address any more.",
    "If you did not make this change, tell an admin of the family site.",
  ]);
}

export function inviteMail(input: {
  to: string;
  siteName: string;
  inviterName: string;
  url: string;
}): Mail {
  return buildMail(input.to, `${input.inviterName} invited you to ${input.siteName}`, [
    "Hello,",
    `${input.inviterName} invited you to ${input.siteName}, the private site for the family's photos, tree, stories and events.`,
    "Use this link to join:",
    input.url,
    `The link works for ${INVITE_DAYS} days.`,
  ]);
}

type EventMailInput = {
  to: string;
  siteName: string;
  /** The member who did the action. */
  byName: string;
  event: EventFields;
  /** The address of the page of the event. */
  url: string;
  /** The address of the page where a member stops these emails. */
  settingsUrl: string;
};

/** The lines about an event that each email about it has. */
const eventLines = (event: EventFields) => [
  event.title,
  eventWhenWords(event),
  ...(event.place === "" ? [] : [event.place]),
];

const stopLines = (input: Pick<EventMailInput, "siteName" | "settingsUrl">) => [
  `You get this email because you are a member of ${input.siteName}. To stop the emails about events, use this page:`,
  input.settingsUrl,
];

/** Tells a member about a new event. */
export function newEventMail(input: EventMailInput): Mail {
  return buildMail(input.to, `${input.event.title}: ${eventWhenWords(input.event)}`, [
    "Hello,",
    `${input.byName} added an event to ${input.siteName}:`,
    ...eventLines(input.event),
    ...input.event.details.split(/\n\s*\n/).filter((part) => part.trim() !== ""),
    "See the event and say if you can come:",
    input.url,
    ...stopLines(input),
  ]);
}

/** Tells a member that an event changed. */
export function changedEventMail(input: EventMailInput): Mail {
  return buildMail(input.to, `Changed: ${input.event.title}`, [
    "Hello,",
    `${input.byName} changed an event on ${input.siteName}. It is now:`,
    ...eventLines(input.event),
    "See the event:",
    input.url,
    ...stopLines(input),
  ]);
}

/** Tells a member that an event does not happen. */
export function cancelledEventMail(input: Omit<EventMailInput, "url">): Mail {
  return buildMail(input.to, `Cancelled: ${input.event.title}`, [
    "Hello,",
    `${input.byName} cancelled this event on ${input.siteName}:`,
    ...eventLines(input.event),
    ...stopLines(input),
  ]);
}

/** Reminds a member of an event that comes in one day or in two days. */
export function reminderEventMail(input: Omit<EventMailInput, "byName"> & { days: number }): Mail {
  const when = input.days === 1 ? "Tomorrow" : `In ${input.days} days`;
  return buildMail(input.to, `${when}: ${input.event.title}`, [
    "Hello,",
    `${when}, the family has this event:`,
    ...eventLines(input.event),
    "See the event and say if you can come:",
    input.url,
    ...stopLines(input),
  ]);
}

/** The weekly email: what the other members put on the site, and the events of the next week. */
export function digestMail(input: {
  to: string;
  siteName: string;
  news: readonly { text: string; url?: string }[];
  coming: readonly { text: string; url: string }[];
  siteUrl: string;
  settingsUrl: string;
}): Mail {
  const lines = (items: readonly { text: string; url?: string }[]) =>
    items.flatMap((one) => (one.url === undefined ? [one.text] : [one.text, one.url]));
  return buildMail(input.to, `New this week on ${input.siteName}`, [
    "Hello,",
    `This is new on ${input.siteName} from the last week.`,
    ...lines(input.news),
    ...(input.coming.length === 0
      ? []
      : ["The family has these events in the next week.", ...lines(input.coming)]),
    `You get this email one time each week because you are a member of ${input.siteName}. The site sends it only when something is new. To stop it, use this page:`,
    input.settingsUrl,
  ]);
}

/** Asks a member for a story of a person of the tree. */
export function askStoryMail(input: {
  to: string;
  siteName: string;
  byName: string;
  personName: string;
  /** The year of the life that the member asks about. Null for no year. */
  year: number | null;
  /** What the member wants to know, in their words. Empty for no question. */
  question: string;
  /** The address of the form for the story. */
  url: string;
}): Mail {
  const from = input.year === null ? "" : ` from ${input.year}`;
  return buildMail(input.to, `${input.byName} asks you for a story of ${input.personName}`, [
    "Hello,",
    `${input.byName} asks if you know a story of ${input.personName}${from}.`,
    ...(input.question === ""
      ? []
      : [
          `${input.byName} wrote:`,
          ...input.question.split(/\n\s*\n/).filter((part) => part.trim() !== ""),
        ]),
    "Write what you remember. A few lines are sufficient:",
    input.url,
    `You get this email because ${input.byName} chose you on ${input.siteName}.`,
  ]);
}

/** Asks a member for a recipe, of a person of the tree or of the family. */
export function askRecipeMail(input: {
  to: string;
  siteName: string;
  byName: string;
  /** The person whose recipe it is. Null when the member asks for a recipe of no one person. */
  personName: string | null;
  /** What the member wants to know, in their words. Empty for no question. */
  question: string;
  /** The address of the form for the recipe. */
  url: string;
}): Mail {
  const of = input.personName === null ? "family recipe" : `recipe of ${input.personName}`;
  return buildMail(input.to, `${input.byName} asks you for a ${of}`, [
    "Hello,",
    `${input.byName} asks if you know a ${of}.`,
    ...(input.question === ""
      ? []
      : [
          `${input.byName} wrote:`,
          ...input.question.split(/\n\s*\n/).filter((part) => part.trim() !== ""),
        ]),
    "Write what you know. You can also add a photo of the recipe on paper:",
    input.url,
    `You get this email because ${input.byName} chose you on ${input.siteName}.`,
  ]);
}
