import nodemailer from "nodemailer";
import type { Config } from "../config.ts";

export type Mail = {
  to: string;
  subject: string;
  text: string;
  html: string;
};

export type Mailer = {
  send(mail: Mail): Promise<void>;
};

/** Sends email through the SMTP server in the configuration. */
export function createSmtpMailer(smtp: Config["smtp"]): Mailer {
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
      await transport.sendMail({ from: smtp.from, ...mail });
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
