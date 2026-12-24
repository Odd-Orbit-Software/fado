import { z } from "zod";

const DEV_DATABASE_URL = "postgres://app:app@127.0.0.1:54320/app";
/** The mail catcher in compose.dev.yaml. It keeps each email and sends none. */
const DEV_SMTP = { host: "127.0.0.1", port: 54325 };

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4310),
  DATABASE_URL: z.url().optional(),
  /** The address that members type to open the site. Links in email use it. */
  PUBLIC_URL: z.url().default("http://localhost:4300"),
  /** The folder of the built web front end. If it is not set, the server does not serve the front end. */
  WEB_DIST: z.string().optional(),
  /** The folder for photos and files that members add. */
  MEDIA_DIR: z.string().default("./data/media"),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  /** The sender of each email, for example `Kelly Family <family@kelly.example>`. */
  MAIL_FROM: z.string().optional(),
});

export type Config = {
  env: "development" | "test" | "production";
  host: string;
  port: number;
  databaseUrl: string;
  /** Has no slash at the end. */
  publicUrl: string;
  webDist: string | undefined;
  mediaDir: string;
  smtp: {
    host: string;
    port: number;
    user: string | undefined;
    password: string | undefined;
    from: string;
    requireTls: boolean;
  };
};

/** Reads the configuration from environment variables. Throws an error that names each bad variable. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`The configuration is not valid.\n${z.prettifyError(parsed.error)}`);
  }
  const values = parsed.data;
  const isProduction = values.NODE_ENV === "production";
  if (isProduction) {
    const missing = (["DATABASE_URL", "SMTP_HOST", "MAIL_FROM"] as const).filter(
      (name) => values[name] === undefined,
    );
    if (missing.length > 0) {
      throw new Error(
        `The configuration is not valid.\nIn production, set these variables: ${missing.join(", ")}.`,
      );
    }
  }
  return {
    env: values.NODE_ENV,
    host: values.HOST,
    port: values.PORT,
    databaseUrl: values.DATABASE_URL ?? DEV_DATABASE_URL,
    publicUrl: values.PUBLIC_URL.replace(/\/+$/, ""),
    webDist: values.WEB_DIST,
    mediaDir: values.MEDIA_DIR,
    smtp: {
      host: values.SMTP_HOST ?? DEV_SMTP.host,
      port: values.SMTP_PORT ?? (values.SMTP_HOST === undefined ? DEV_SMTP.port : 587),
      user: values.SMTP_USER,
      password: values.SMTP_PASSWORD,
      from: values.MAIL_FROM ?? "Family site <family@localhost>",
      // The development mail catcher has no TLS. A real mail server must use it.
      requireTls: isProduction,
    },
  };
}
