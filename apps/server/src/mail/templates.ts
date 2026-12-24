import { INVITE_DAYS, LOGIN_LINK_MINUTES } from "@app/shared";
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
