import {
  DEFAULT_INKS,
  displayNameSchema,
  type PublicFamily,
  publicFamilySchema,
} from "@app/shared";
import { asc } from "drizzle-orm";
import { z } from "zod";
import { account, family } from "../../db/schema.ts";
import { adminProcedure, memberProcedure, publicProcedure, router } from "../../trpc/trpc.ts";
import { crestInks } from "../media/crest-inks.ts";
import { crestUrlFor } from "../media/crest-url.ts";

export const familyRouter = router({
  /** The facts that the login page shows before a member logs in. */
  public: publicProcedure
    .output(publicFamilySchema)
    .query(async ({ ctx }): Promise<PublicFamily> => {
      const [row] = await ctx.db.select().from(family).limit(1);
      if (row === undefined) {
        return { isSetUp: false, name: null, crestUrl: null, inks: DEFAULT_INKS };
      }
      return {
        isSetUp: row.setupCompletedAt !== null,
        name: row.name,
        crestUrl: crestUrlFor(row.crestPath),
        inks: await crestInks(ctx.config.mediaDir, row.crestPath),
      };
    }),

  /** The members of the site. A member sees names and roles, and no email addresses. */
  members: memberProcedure.query(({ ctx }) =>
    ctx.db
      .select({ id: account.id, name: account.name, role: account.role })
      .from(account)
      .orderBy(asc(account.name), asc(account.id)),
  ),

  /** Changes the name of the family. The login page and each email show this name. */
  setName: adminProcedure
    .input(z.object({ name: displayNameSchema }))
    .mutation(async ({ ctx, input }) => {
      await ctx.db.update(family).set({ name: input.name });
      return { name: input.name };
    }),
});
