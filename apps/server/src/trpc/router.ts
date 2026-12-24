import { sql } from "drizzle-orm";
import { albumRouter, sharedRouter } from "../features/albums/router.ts";
import { authRouter } from "../features/auth/router.ts";
import { binRouter } from "../features/bin/router.ts";
import { commentRouter } from "../features/comments/router.ts";
import { eventRouter } from "../features/events/router.ts";
import { familyRouter } from "../features/family/router.ts";
import { inviteRouter } from "../features/invites/router.ts";
import { recipeRouter } from "../features/recipes/router.ts";
import { searchRouter } from "../features/search/router.ts";
import { setupRouter } from "../features/setup/router.ts";
import { storyRouter } from "../features/stories/router.ts";
import { treeRouter } from "../features/tree/router.ts";
import { publicProcedure, router } from "./trpc.ts";

export const appRouter = router({
  /** Tells a monitor that the server and the database respond. */
  health: publicProcedure.query(async ({ ctx }) => {
    await ctx.db.execute(sql`select 1`);
    return { status: "ok" as const };
  }),
  album: albumRouter,
  auth: authRouter,
  bin: binRouter,
  comment: commentRouter,
  event: eventRouter,
  family: familyRouter,
  invite: inviteRouter,
  search: searchRouter,
  setup: setupRouter,
  shared: sharedRouter,
  recipe: recipeRouter,
  story: storyRouter,
  tree: treeRouter,
});

export type AppRouter = typeof appRouter;
