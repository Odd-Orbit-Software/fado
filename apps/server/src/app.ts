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
    await app.register(fastifyStatic, { root: config.webDist, wildcard: false });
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
