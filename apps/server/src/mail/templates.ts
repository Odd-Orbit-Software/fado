import { type EventFields, eventWhenWords, INVITE_DAYS, LOGIN_LINK_MINUTES } from "@app/shared";
import type { Mail, MailBlock, MailLook } from "./mailer.ts";

/** The parts of some text that an empty line separates. */
const paragraphsOf = (text: string) => text.split(/\n\s*\n/).filter((part) => part.trim() !== "");

/**
 * Builds an email. `lines` are the form with no HTML: a line that is an address stays alone on its line.
 * `blocks` are the HTML form. The mailer gives them the look of the family site.
 */
function buildMail(
  to: string,
  subject: string,
  look: MailLook,
  siteName: string,
  lines: string[],
  blocks: MailBlock[],
): Mail {
  return { to, subject, text: `${lines.join("\n\n")}\n`, siteName, look, blocks };
}

export function loginLinkMail(input: { to: string; siteName: string; url: string }): Mail {
  return buildMail(
    input.to,
    `Your sign-in link for ${input.siteName}`,
    "heart",
    input.siteName,
    [
      "Hello,",
      `Use this link to sign in to ${input.siteName}:`,
      input.url,
      `The link works one time, for ${LOGIN_LINK_MINUTES} minutes.`,
      "If you did not ask for this link, you can ignore this email.",
    ],
    [
      { kind: "title", text: "Your sign-in link" },
      { kind: "text", text: `Use this button to sign in to ${input.siteName}.` },
      { kind: "button", label: "Sign in", url: input.url },
      { kind: "text", text: `The link works one time, for ${LOGIN_LINK_MINUTES} minutes.` },
      { kind: "note", text: "If you did not ask for this link, you can ignore this email." },
    ],
  );
}

export function newEmailMail(input: { to: string; siteName: string; url: string }): Mail {
  return buildMail(
    input.to,
    `Confirm your new email address for ${input.siteName}`,
    "heart",
    input.siteName,
    [
      "Hello,",
      `You asked to use this email address for ${input.siteName}. Use this link to confirm it:`,
      input.url,
      `The link works one time, for ${LOGIN_LINK_MINUTES} minutes. Your old address stays until you use the link.`,
      "If you did not ask for this, you can ignore this email.",
    ],
    [
      { kind: "title", text: "Confirm your new email address" },
      { kind: "text", text: `You asked to use this email address for ${input.siteName}.` },
      { kind: "button", label: "Confirm this address", url: input.url },
      {
        kind: "text",
        text: `The link works one time, for ${LOGIN_LINK_MINUTES} minutes. Your old address stays until you use the link.`,
      },
      { kind: "note", text: "If you did not ask for this, you can ignore this email." },
    ],
  );
}

export function emailChangedMail(input: { to: string; siteName: string; newEmail: string }): Mail {
  return buildMail(
    input.to,
    `Your email address for ${input.siteName} changed`,
    "heart",
    input.siteName,
    [
      "Hello,",
      `The email address of your account on ${input.siteName} is now ${input.newEmail}.`,
      "The site does not send emails to this address any more.",
      "If you did not make this change, tell an admin of the family site.",
    ],
    [
      { kind: "title", text: "Your email address changed" },
      {
        kind: "text",
        text: `The email address of your account on ${input.siteName} is now ${input.newEmail}.`,
      },
      { kind: "text", text: "The site does not send emails to this address any more." },
      { kind: "note", text: "If you did not make this change, tell an admin of the family site." },
    ],
  );
}

export function inviteMail(input: {
  to: string;
  siteName: string;
  inviterName: string;
  url: string;
}): Mail {
  return buildMail(
    input.to,
    `${input.inviterName} invited you to ${input.siteName}`,
    "heart",
    input.siteName,
    [
      "Hello,",
      `${input.inviterName} invited you to ${input.siteName}, the private site for the family's photos, tree, stories and events.`,
      "Use this link to join:",
      input.url,
      `The link works for ${INVITE_DAYS} days.`,
    ],
    [
      { kind: "title", text: `${input.inviterName} invited you` },
      {
        kind: "text",
        text: `${input.siteName} is the private site for the family's photos, tree, stories and events.`,
      },
      { kind: "button", label: "Join the family site", url: input.url },
      { kind: "text", text: `The link works for ${INVITE_DAYS} days.` },
    ],
  );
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

/** The time and the place of an event, for the HTML form. */
const eventFacts = (event: EventFields): MailBlock => ({
  kind: "facts",
  strong: eventWhenWords(event),
  lines: event.place === "" ? [] : [event.place],
});

const stopNote = (input: Pick<EventMailInput, "siteName" | "settingsUrl">): MailBlock => ({
  kind: "note",
  text: `You get this email because you are a member of ${input.siteName}.`,
  link: { label: "Stop the emails about events", url: input.settingsUrl },
});

const stopLines = (input: Pick<EventMailInput, "siteName" | "settingsUrl">) => [
  `You get this email because you are a member of ${input.siteName}. To stop the emails about events, use this page:`,
  input.settingsUrl,
];

/** Tells a member about a new event. */
export function newEventMail(input: EventMailInput): Mail {
  return buildMail(
    input.to,
    `${input.event.title}: ${eventWhenWords(input.event)}`,
    "core",
    input.siteName,
    [
      "Hello,",
      `${input.byName} added an event to ${input.siteName}:`,
      ...eventLines(input.event),
      ...paragraphsOf(input.event.details),
      "See the event and say if you can come:",
      input.url,
      ...stopLines(input),
    ],
    [
      { kind: "text", text: `${input.byName} added an event.`, soft: true },
      { kind: "title", text: input.event.title },
      eventFacts(input.event),
      ...paragraphsOf(input.event.details).map((text): MailBlock => ({ kind: "text", text })),
      { kind: "button", label: "See the event", url: input.url },
      { kind: "text", text: "On the page of the event, say if you can come.", soft: true },
      stopNote(input),
    ],
  );
}

/** Tells a member that an event changed. */
export function changedEventMail(input: EventMailInput): Mail {
  return buildMail(
    input.to,
    `Changed: ${input.event.title}`,
    "core",
    input.siteName,
    [
      "Hello,",
      `${input.byName} changed an event on ${input.siteName}. It is now:`,
      ...eventLines(input.event),
      "See the event:",
      input.url,
      ...stopLines(input),
    ],
    [
      { kind: "text", text: `${input.byName} changed an event. It is now:`, soft: true },
      { kind: "title", text: input.event.title },
      eventFacts(input.event),
      { kind: "button", label: "See the event", url: input.url },
      stopNote(input),
    ],
  );
}

/** Tells a member that an event does not happen. */
export function cancelledEventMail(input: Omit<EventMailInput, "url">): Mail {
  return buildMail(
    input.to,
    `Cancelled: ${input.event.title}`,
    "core",
    input.siteName,
    [
      "Hello,",
      `${input.byName} cancelled this event on ${input.siteName}:`,
      ...eventLines(input.event),
      ...stopLines(input),
    ],
    [
      { kind: "text", text: `${input.byName} cancelled this event.`, soft: true },
      { kind: "title", text: input.event.title },
      eventFacts(input.event),
      stopNote(input),
    ],
  );
}

/** Reminds a member of an event that comes in one day or in two days. */
export function reminderEventMail(input: Omit<EventMailInput, "byName"> & { days: number }): Mail {
  const when = input.days === 1 ? "Tomorrow" : `In ${input.days} days`;
  return buildMail(
    input.to,
    `${when}: ${input.event.title}`,
    "core",
    input.siteName,
    [
      "Hello,",
      `${when}, the family has this event:`,
      ...eventLines(input.event),
      "See the event and say if you can come:",
      input.url,
      ...stopLines(input),
    ],
    [
      { kind: "text", text: `${when}, the family has this event.`, soft: true },
      { kind: "title", text: input.event.title },
      eventFacts(input.event),
      { kind: "button", label: "See the event", url: input.url },
      { kind: "text", text: "On the page of the event, say if you can come.", soft: true },
      stopNote(input),
    ],
  );
}

/**
 * One line of the weekly email. `text` is the line of the form with no HTML.
 * `title` and `line` are the two lines of its row in the HTML form.
 */
export type DigestLine = { text: string; title: string; line: string; url?: string };

const rowOf = (one: DigestLine) => ({
  title: one.title,
  line: one.line,
  ...(one.url === undefined ? {} : { url: one.url }),
});

/** The weekly email: what the other members put on the site, and the events of the next week. */
export function digestMail(input: {
  to: string;
  siteName: string;
  news: readonly DigestLine[];
  coming: readonly DigestLine[];
  siteUrl: string;
  settingsUrl: string;
}): Mail {
  const lines = (items: readonly { text: string; url?: string }[]) =>
    items.flatMap((one) => (one.url === undefined ? [one.text] : [one.text, one.url]));
  return buildMail(
    input.to,
    `New this week on ${input.siteName}`,
    "core",
    input.siteName,
    [
      "Hello,",
      `This is new on ${input.siteName} from the last week.`,
      ...lines(input.news),
      ...(input.coming.length === 0
        ? []
        : ["The family has these events in the next week.", ...lines(input.coming)]),
      `You get this email one time each week because you are a member of ${input.siteName}. The site sends it only when something is new. To stop it, use this page:`,
      input.settingsUrl,
    ],
    [
      { kind: "title", text: "New this week" },
      { kind: "text", text: `The family put this on ${input.siteName} in the last week.` },
      { kind: "rows", rows: input.news.map(rowOf) },
      ...(input.coming.length === 0
        ? []
        : ([
            { kind: "heading", text: "In the next week" },
            { kind: "rows", rows: input.coming.map(rowOf) },
          ] satisfies MailBlock[])),
      { kind: "button", label: "Go to the site", url: input.siteUrl },
      {
        kind: "note",
        text: "You get this email one time each week, and only when something is new.",
        link: { label: "Stop the weekly email", url: input.settingsUrl },
      },
    ],
  );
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
  return buildMail(
    input.to,
    `${input.byName} asks you for a story of ${input.personName}`,
    "core",
    input.siteName,
    [
      "Hello,",
      `${input.byName} asks if you know a story of ${input.personName}${from}.`,
      ...(input.question === "" ? [] : [`${input.byName} wrote:`, ...paragraphsOf(input.question)]),
      "Write what you remember. A few lines are sufficient:",
      input.url,
      `You get this email because ${input.byName} chose you on ${input.siteName}.`,
    ],
    [
      { kind: "text", text: `${input.byName} asks you:`, soft: true },
      { kind: "title", text: `Do you know a story of ${input.personName}${from}?` },
      ...(input.question === ""
        ? []
        : ([
            { kind: "text", text: `${input.byName} wrote:`, soft: true },
            { kind: "quote", paragraphs: paragraphsOf(input.question) },
          ] satisfies MailBlock[])),
      { kind: "text", text: "Write what you remember. A few lines are sufficient." },
      { kind: "button", label: "Write the story", url: input.url },
      {
        kind: "note",
        text: `You get this email because ${input.byName} chose you on ${input.siteName}.`,
      },
    ],
  );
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
  return buildMail(
    input.to,
    `${input.byName} asks you for a ${of}`,
    "core",
    input.siteName,
    [
      "Hello,",
      `${input.byName} asks if you know a ${of}.`,
      ...(input.question === "" ? [] : [`${input.byName} wrote:`, ...paragraphsOf(input.question)]),
      "Write what you know. You can also add a photo of the recipe on paper:",
      input.url,
      `You get this email because ${input.byName} chose you on ${input.siteName}.`,
    ],
    [
      { kind: "text", text: `${input.byName} asks you:`, soft: true },
      { kind: "title", text: `Do you know a ${of}?` },
      ...(input.question === ""
        ? []
        : ([
            { kind: "text", text: `${input.byName} wrote:`, soft: true },
            { kind: "quote", paragraphs: paragraphsOf(input.question) },
          ] satisfies MailBlock[])),
      {
        kind: "text",
        text: "Write what you know. You can also add a photo of the recipe on paper.",
      },
      { kind: "button", label: "Write the recipe", url: input.url },
      {
        kind: "note",
        text: `You get this email because ${input.byName} chose you on ${input.siteName}.`,
      },
    ],
  );
}
