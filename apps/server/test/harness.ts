import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { sql } from "drizzle-orm";
import { type AppOptions, buildApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { createDatabase } from "../src/db/client.ts";
import { account } from "../src/db/schema.ts";
import { createSession, SESSION_COOKIE } from "../src/features/auth/sessions.ts";
import { createMemoryMailer } from "../src/mail/mailer.ts";
import { TEST_DATABASE_URL } from "./database.ts";

export const PUBLIC_URL = "https://family.test";

type CallResult = {
  status: number;
  // biome-ignore lint/suspicious/noExplicitAny: each test knows the shape of the data it asked for.
  data: any;
  message: string | undefined;
};

/** Starts the server for one test, with an empty database and a mailer that keeps each email. */
export async function startTestApp({
  webDist,
  ...options
}: Pick<AppOptions, "setupToken"> & {
  /** The folder of a built web app. Without it, the server serves no pages. */
  webDist?: string;
} = {}) {
  const mediaDir = await mkdtemp(path.join(tmpdir(), "app-test-media-"));
  const config = loadConfig({
    NODE_ENV: "test",
    DATABASE_URL: TEST_DATABASE_URL,
    PUBLIC_URL,
    MEDIA_DIR: mediaDir,
    ...(webDist === undefined ? {} : { WEB_DIST: webDist }),
  });
  const database = createDatabase(config.databaseUrl);
  const { db } = database;
  await db.execute(
    sql`truncate table family, account, person, tree_change, album, story, recipe, event restart identity cascade`,
  );
  const { mailer, sent } = createMemoryMailer();
  // The tests wait for the work that the server does after an answer.
  const jobs: Promise<void>[] = [];
  const app = await buildApp({
    config,
    db,
    mailer,
    later: (work) => void jobs.push(work()),
    ...options,
  });

  /** A browser with its own cookies. */
  function browser() {
    const cookies = new Map<string, string>();

    async function call(method: "GET" | "POST", path: string, input: unknown): Promise<CallResult> {
      const hasInput = input !== undefined;
      const query =
        method === "GET" && hasInput ? `?input=${encodeURIComponent(JSON.stringify(input))}` : "";
      const response = await app.inject({
        method,
        url: `/api/trpc/${path}${query}`,
        cookies: Object.fromEntries(cookies),
        // A browser always names the content type of a POST, also when the POST has no input.
        ...(method === "POST" ? { headers: { "content-type": "application/json" } } : {}),
        ...(method === "POST" && hasInput ? { payload: JSON.stringify(input) } : {}),
      });
      for (const cookie of response.cookies) {
        if (cookie.value === "") {
          cookies.delete(cookie.name);
        } else {
          cookies.set(cookie.name, cookie.value);
        }
      }
      const body = response.json();
      return { status: response.statusCode, data: body.result?.data, message: body.error?.message };
    }

    /** Sends a request that is not an API call, with the cookies of this browser. */
    function request(options: {
      method: "GET" | "PUT" | "POST";
      url: string;
      body?: Buffer;
      type?: string;
      headers?: Record<string, string>;
    }) {
      return app.inject({
        method: options.method,
        url: options.url,
        cookies: Object.fromEntries(cookies),
        ...(options.body === undefined ? {} : { payload: options.body }),
        headers: {
          ...options.headers,
          ...(options.type === undefined ? {} : { "content-type": options.type }),
        },
      });
    }

    return {
      cookies,
      request,
      query: (path: string, input?: unknown) => call("GET", path, input),
      mutate: (path: string, input?: unknown) => call("POST", path, input),
      /** Logs the browser in as an account, without the email link. */
      async signInAs(accountId: string) {
        const session = await createSession(db, accountId);
        cookies.set(SESSION_COOKIE, session.token);
      },
    };
  }

  async function addAccount(values: { email: string; name: string; role?: "admin" | "member" }) {
    const [row] = await db.insert(account).values(values).returning();
    if (row === undefined) {
      throw new Error("The account was not made.");
    }
    return row;
  }

  /** The token in the link of the most recent email. */
  function lastToken() {
    const token = sent.at(-1)?.text.match(/#token=([\w-]+)/)?.[1];
    if (token === undefined) {
      throw new Error("The most recent email has no link with a token.");
    }
    return token;
  }

  return {
    app,
    config,
    mediaDir,
    db,
    mailer,
    sent,
    browser,
    addAccount,
    lastToken,
    /** Waits until the server did the work that it does after an answer. */
    async idle() {
      await Promise.all(jobs.splice(0));
    },
    async close() {
      await app.close();
      await database.close();
      await rm(mediaDir, { recursive: true, force: true });
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startTestApp>>;
