import path from "node:path";
import fastifyCookie from "@fastify/cookie";
import fastifyStatic from "@fastify/static";
import { type FastifyTRPCPluginOptions, fastifyTRPCPlugin } from "@trpc/server/adapters/fastify";
import Fastify from "fastify";
import { GUEST_COOKIE } from "./features/albums/guests.ts";
import { registerExportRoute } from "./features/archive/export.ts";
import { registerGedcomRoutes } from "./features/archive/gedcom.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "./features/auth/sessions.ts";
import { registerEventRoutes } from "./features/events/calendar.ts";
import { registerFeedRoute } from "./features/events/feed.ts";
import { hideFeedToken } from "./features/events/feed-url.ts";
import { registerInstallRoutes } from "./features/install/routes.ts";
import { registerAlbumMediaRoutes } from "./features/media/album.ts";
import { registerCrestRoutes } from "./features/media/crest.ts";
import { registerPersonMediaRoutes } from "./features/media/person.ts";
import { registerRecordingRoutes } from "./features/media/recording.ts";
import { RateLimiter } from "./security/rate-limit.ts";
import { type AppRouter, appRouter } from "./trpc/router.ts";
import type { Context, Services } from "./trpc/trpc.ts";

export const API_PREFIX = "/api";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

export type AppOptions = Omit<Services, "limits" | "setupToken" | "later"> & {
  setupToken?: string | null;
  /** Tests give their own, so they can wait for the work. */
  later?: Services["later"];
};

/**
 * What a page of the site can load: only files of the site itself.
 * A script from a different place does not run, also when a text of a member has one.
 */
const PAGE_POLICY = [
  "default-src 'self'",
  // A new photo and a new recording show before the server has them.
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  // The pages set some sizes with the style attribute.
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

export async function buildApp(options: AppOptions) {
  const { config } = options;
  /** The work that is not done yet. The server waits for it before it stops. */
  const pending = new Set<Promise<void>>();
  const services: Services = {
    ...options,
    later:
      options.later ??
      ((work) => {
        const job = work()
          .catch((error: unknown) => app.log.error({ err: error }, "Work after an answer failed"))
          .finally(() => pending.delete(job));
        pending.add(job);
      }),
    setupToken: options.setupToken ?? null,
    limits: {
      loginLinkByClient: new RateLimiter(10, FIFTEEN_MINUTES),
      passwordByClient: new RateLimiter(10, FIFTEEN_MINUTES),
      sharePasswordByClient: new RateLimiter(10, FIFTEEN_MINUTES),
      askByAccount: new RateLimiter(20, 60 * 60 * 1000),
    },
  };

  const app = Fastify({
    logger:
      config.env === "test"
        ? false
        : {
            level: "info",
            serializers: {
              // The address of a family calendar has a secret part. The log must not keep it.
              req: (request) => ({
                method: request.method,
                url: hideFeedToken(request.url),
                host: request.host,
                remoteAddress: request.ip,
                remotePort: request.socket.remotePort ?? 0,
              }),
            },
          },
    // Caddy is the only client of the server in production.
    trustProxy: config.env === "production",
  });

  await app.register(fastifyCookie);

  // The headers that protect the family, on each answer.
  const isHttps = config.env === "production" && config.publicUrl.startsWith("https://");
  app.addHook("onSend", async (_request, reply) => {
    reply
      // A browser must not guess the type of a file that a member added.
      .header("x-content-type-options", "nosniff")
      // A different site must not get the address of a page: an address can have a secret part.
      .header("referrer-policy", "same-origin")
      // A different site must not show this site in a frame.
      .header("x-frame-options", "DENY")
      // A family site is private. Search engines must not list it.
      .header("x-robots-tag", "noindex, nofollow");
    if (isHttps) {
      // After the first visit, a browser uses only HTTPS for this site.
      reply.header("strict-transport-security", "max-age=31536000");
    }
    if (String(reply.getHeader("content-type") ?? "").startsWith("text/html")) {
      reply.header("content-security-policy", PAGE_POLICY);
    }
  });
  app.addHook("onClose", async () => {
    await Promise.all(pending);
  });

  await app.register(fastifyTRPCPlugin, {
    prefix: `${API_PREFIX}/trpc`,
    trpcOptions: {
      router: appRouter,
      async createContext({ req, res }): Promise<Context> {
        const sessionToken = req.cookies[SESSION_COOKIE] ?? null;
        const cookieOptions = {
          path: "/",
          httpOnly: true,
          sameSite: "lax",
          secure: config.env === "production",
        } as const;
        return {
          ...services,
          sessionToken,
          account:
            sessionToken === null
              ? null
              : await findAccountBySessionToken(services.db, sessionToken),
          guestToken: req.cookies[GUEST_COOKIE] ?? null,
          clientAddress: req.ip,
          setSessionCookie(token, expiresAt) {
            res.setCookie(SESSION_COOKIE, token, { ...cookieOptions, expires: expiresAt });
          },
          setGuestCookie(token, expiresAt) {
            res.setCookie(GUEST_COOKIE, token, { ...cookieOptions, expires: expiresAt });
          },
          clearSessionCookie() {
            res.clearCookie(SESSION_COOKIE, cookieOptions);
          },
        };
      },
      onError({ path, error }) {
        // A member causes most errors, for example with a link that is too old. Those are not faults.
        if (error.code === "INTERNAL_SERVER_ERROR") {
          app.log.error({ path, err: error }, "API call failed");
        }
      },
    } satisfies FastifyTRPCPluginOptions<AppRouter>["trpcOptions"],
  });

  registerCrestRoutes(app, services);
  registerPersonMediaRoutes(app, services);
  registerAlbumMediaRoutes(app, services);
  registerRecordingRoutes(app, services);
  registerEventRoutes(app, services);
  registerFeedRoute(app, services);
  registerGedcomRoutes(app, services);
  registerExportRoute(app, services);
  registerInstallRoutes(app, services);

  if (config.webDist !== undefined) {
    await app.register(fastifyStatic, {
      root: config.webDist,
      wildcard: false,
      setHeaders(response, file) {
        // The built files have a hash in their names, so a browser can keep them for a year.
        // The browser asks for each other file again, so a new version of the site shows immediately.
        response.header(
          "cache-control",
          file.includes(`${path.sep}assets${path.sep}`)
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        );
        // The typefaces have no hash in their names. A mail program on a different
        // address reads them for the emails of the site, so each origin can get them.
        if (file.includes(`${path.sep}fonts${path.sep}`)) {
          response.header("cache-control", "public, max-age=604800");
          response.header("access-control-allow-origin", "*");
        }
      },
    });
  }

  // The front end is a single-page app. Each page address that is not an API
  // address gets index.html, and the front end shows the correct page.
  app.setNotFoundHandler((request, reply) => {
    const isApiCall = request.url === API_PREFIX || request.url.startsWith(`${API_PREFIX}/`);
    if (config.webDist === undefined || isApiCall || request.method !== "GET") {
      return reply.code(404).send({ error: "Not found" });
    }
    return reply.sendFile("index.html");
  });

  return app;
}
