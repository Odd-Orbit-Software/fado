import nodemailer from "nodemailer";
import type { Config } from "../config.ts";

/**
 * The look of an email.
 * - `heart`: an email that opens the door of the site, for example a sign-in link.
 *   It looks like the sign-in page: the crest at the heart of the rings, centred words, a black button.
 * - `core`: an email from inside the site, for example an event. It is a letter with the strip
 *   from the heart of the tree to the bark at its top.
 */
export type MailLook = "heart" | "core";

/** One part of the HTML form of an email, from the top to the bottom. */
export type MailBlock =
  /** The one title of the email. */
  | { kind: "title"; text: string }
  /** A paragraph. `soft` is for a line that is less important. */
  | { kind: "text"; text: string; soft?: boolean }
  /** The time and the place of an event: one heavy line, then usual lines. */
  | { kind: "facts"; strong: string; lines: string[] }
  /** The words of a member, for example a question. */
  | { kind: "quote"; paragraphs: string[] }
  /** The one action of the email. */
  | { kind: "button"; label: string; url: string }
  /** The title of a list. */
  | { kind: "heading"; text: string }
  /** A list. A row with an address is a link. */
  | { kind: "rows"; rows: { title: string; line: string; url?: string }[] }
  /** A small line at the end, for example how to stop the emails. */
  | { kind: "note"; text: string; link?: { label: string; url: string } };

export type Mail = {
  to: string;
  subject: string;
  /** The form of the email with no HTML. */
  text: string;
  /** The name of the family site, for the top of the HTML form. */
  siteName: string;
  look: MailLook;
  blocks: MailBlock[];
};

/** A picture that is a part of an email. The HTML shows it with the address `cid:` and the id. */
export type MailPicture = { cid: string; filename: string; content: Buffer };

/** Makes the HTML form of an email, with its pictures. */
export type DressMail = (mail: Mail) => Promise<{ html: string; pictures: MailPicture[] }>;

export type Mailer = {
  send(mail: Mail): Promise<void>;
};

/** Sends email through the SMTP server in the configuration. */
export function createSmtpMailer(smtp: Config["smtp"], dress: DressMail): Mailer {
  const transport = nodemailer.createTransport({
    host: smtp.host,
    port: smtp.port,
    // Port 465 uses TLS from the first byte. Other ports start plain and then change to TLS.
    secure: smtp.port === 465,
    requireTLS: smtp.requireTls,
    ...(smtp.user === undefined ? {} : { auth: { user: smtp.user, pass: smtp.password ?? "" } }),
  });
  return {
    async send(mail) {
      const { html, pictures } = await dress(mail);
      await transport.sendMail({
        from: smtp.from,
        to: mail.to,
        subject: mail.subject,
        text: mail.text,
        html,
        // The pictures are in the email, so a mail program shows them with no request to the site.
        attachments: pictures.map((picture) => ({
          ...picture,
          contentType: "image/png",
          contentDisposition: "inline" as const,
        })),
      });
    },
  };
}

/** Keeps each email in a list. Tests use it to read the links that the server sent. */
export function createMemoryMailer() {
  const sent: Mail[] = [];
  const mailer: Mailer = {
    async send(mail) {
      sent.push(mail);
    },
  };
  return { mailer, sent };
}
