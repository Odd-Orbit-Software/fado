import { readFile } from "node:fs/promises";
import path from "node:path";
import type { FastifyInstance } from "fastify";
import { family } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { ICON_SIZES, type IconSize, makeIcon, shortName } from "./icon.ts";

/**
 * Adds the routes that let a member put the site on the home screen of a phone:
 * the web app manifest and the icons. Each visitor gets them, as each visitor gets the crest.
 */
export function registerInstallRoutes(app: FastifyInstance, { db, config }: Services) {
  const mediaRoot = path.resolve(config.mediaDir);
  // The server draws an icon one time for each crest.
  const drawn = new Map<string, Promise<Buffer>>();

  async function site() {
    const [row] = await db
      .select({ name: family.name, crestPath: family.crestPath })
      .from(family)
      .limit(1);
    return { name: row?.name ?? "Family", crestPath: row?.crestPath ?? null };
  }
  /** The part of an address that changes when the crest changes. */
  const versionOf = (crestPath: string | null) =>
    crestPath === null ? "rings" : crestPath.slice(crestPath.lastIndexOf("/") + 1).slice(0, 12);

  app.get("/api/app/manifest.webmanifest", async (_request, reply) => {
    const { name, crestPath } = await site();
    const version = versionOf(crestPath);
    const icon = (size: IconSize, purpose: "any" | "maskable") => ({
      src: `/api/app/icon-${size}${purpose === "maskable" ? "-maskable" : ""}.png?v=${version}`,
      sizes: `${size}x${size}`,
      type: "image/png",
      purpose,
    });
    return reply
      .header("content-type", "application/manifest+json; charset=utf-8")
      .header("cache-control", "no-cache")
      .send(
        JSON.stringify({
          name,
          short_name: shortName(name),
          id: "/",
          start_url: "/",
          scope: "/",
          display: "standalone",
          background_color: "#ffffff",
          theme_color: "#ffffff",
          icons: [icon(192, "any"), icon(512, "any"), icon(192, "maskable"), icon(512, "maskable")],
        }),
      );
  });

  app.get<{ Params: { file: string }; Querystring: { v?: string } }>(
    "/api/app/:file",
    async (request, reply) => {
      const found = /^icon-(\d+)(-maskable)?\.png$/.exec(request.params.file);
      const size = ICON_SIZES.find((one) => one === Number(found?.[1]));
      if (found === null || size === undefined) {
        return reply.code(404).send({ error: "Not found" });
      }
      const { crestPath } = await site();
      const key = `${crestPath ?? ""}|${size}|${found[2] ?? ""}`;
      let icon = drawn.get(key);
      if (icon === undefined) {
        icon = (async () =>
          makeIcon(
            crestPath === null
              ? null
              : await readFile(path.join(mediaRoot, crestPath)).catch(() => null),
            size,
            found[2] !== undefined,
          ))();
        // An older crest does not come back, so its icons can go.
        if (drawn.size >= 16) {
          drawn.clear();
        }
        drawn.set(key, icon);
        icon.catch(() => drawn.delete(key));
      }
      return (
        reply
          .header("content-type", "image/png")
          .header("x-content-type-options", "nosniff")
          // An address with the version of the crest never changes. Without it, the browser asks again after one hour.
          .header(
            "cache-control",
            request.query.v === versionOf(crestPath)
              ? "public, max-age=31536000, immutable"
              : "public, max-age=3600",
          )
          .send(await icon)
      );
    },
  );
}
