import { readFile } from "node:fs/promises";
import path from "node:path";
import { familyInitials } from "@app/shared";
import type { Config } from "../config.ts";
import type { Database } from "../db/client.ts";
import { family } from "../db/schema.ts";
import { crestInks } from "../features/media/crest-inks.ts";
import { coreArt, heartArt } from "./art.ts";
import { renderMailHtml } from "./html.ts";
import type { DressMail } from "./mailer.ts";

/** The id of the picture at the top of an email. */
const PICTURE_CID = "tree@family-site";

/**
 * Gives each email the look of the family site: the crest at the heart of the rings,
 * the deep colour of the crest and the present year.
 * An email always goes out. If the server cannot make the picture, the email has none.
 */
export function createMailDresser({
  db,
  config,
}: {
  db: Database;
  config: Pick<Config, "mediaDir" | "publicUrl">;
}): DressMail {
  // The newest picture of each look. The key changes with the crest, the name and the year.
  const kept = new Map<string, { key: string; picture: Promise<Buffer | null> }>();

  return async (mail) => {
    const [row] = await db.select({ crestPath: family.crestPath }).from(family).limit(1);
    const crestPath = row?.crestPath ?? null;
    const year = new Date().getUTCFullYear();
    const initials = familyInitials(mail.siteName);

    const key = `${crestPath ?? ""}|${initials}|${year}`;
    let known = kept.get(mail.look);
    if (known === undefined || known.key !== key) {
      const picture = (async () => {
        const crest =
          crestPath === null
            ? null
            : await readFile(path.join(path.resolve(config.mediaDir), crestPath)).catch(() => null);
        return (mail.look === "heart" ? heartArt : coreArt)({ crest, initials, year });
      })().catch(() => null);
      known = { key, picture };
      kept.set(mail.look, known);
    }
    const picture = await known.picture;
    const inks = await crestInks(config.mediaDir, crestPath);

    return {
      html: renderMailHtml(mail, {
        deep: inks.deep,
        pictureCid: picture === null ? null : PICTURE_CID,
        year,
        fontsUrl: `${config.publicUrl}/fonts`,
      }),
      pictures:
        picture === null ? [] : [{ cid: PICTURE_CID, filename: "tree.png", content: picture }],
    };
  };
}
