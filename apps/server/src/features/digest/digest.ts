import { addDays, eventWhenWords } from "@app/shared";
import { and, asc, count, eq, gt, gte, isNotNull, isNull, lt, lte, or } from "drizzle-orm";
import {
  account,
  album,
  comment,
  event,
  family,
  photo,
  recipe,
  story,
  treeChange,
} from "../../db/schema.ts";
import { type DigestLine, digestMail } from "../../mail/templates.ts";
import type { Services } from "../../trpc/trpc.ts";
import { photoPageOf } from "../albums/router.ts";

/** The server sends the weekly email on this day of the week. 0 is Sunday. */
const DIGEST_DAY = 0;
/** The server sends no weekly email before this hour, on the clock of the server (UTC in the container). */
const FIRST_HOUR = 8;
const DAY = 24 * 60 * 60 * 1000;

/** One line of the weekly email. `by` is the member who did it: that member does not read about it. */
type News = DigestLine & { by: string | null };

const many = (number: number, one: string, more: string) =>
  `${number.toLocaleString("en-GB")} ${number === 1 ? one : more}`;

/** What the members put on the site from `since` to `now`. */
export async function newsOf(
  { db, config }: Pick<Services, "db" | "config">,
  since: Date,
  now: Date,
) {
  const site = config.publicUrl;
  const news: News[] = [];

  const photos = await db
    .select({
      albumId: album.id,
      albumName: album.name,
      by: photo.addedBy,
      byName: account.name,
      total: count(),
    })
    .from(photo)
    .innerJoin(album, and(eq(photo.albumId, album.id), isNull(album.removedAt)))
    .leftJoin(account, eq(account.id, photo.addedBy))
    .where(and(isNull(photo.removedAt), gte(photo.createdAt, since), lt(photo.createdAt, now)))
    .groupBy(album.id, photo.addedBy, account.name)
    .orderBy(asc(album.name));
  for (const row of photos) {
    news.push({
      by: row.by,
      text: `${row.byName ?? "A member"} added ${many(row.total, "photo", "photos")} to the album “${row.albumName}”:`,
      title: row.albumName,
      line: `${many(row.total, "new photo", "new photos")} in this album. ${row.byName ?? "A member"} added them.`,
      url: `${site}/photos/${row.albumId}`,
    });
  }

  const stories = await db
    .select({ id: story.id, title: story.title, by: story.createdBy, byName: account.name })
    .from(story)
    .leftJoin(account, eq(account.id, story.createdBy))
    .where(and(isNull(story.removedAt), gte(story.createdAt, since), lt(story.createdAt, now)))
    .orderBy(asc(story.createdAt));
  for (const row of stories) {
    news.push({
      by: row.by,
      text: `${row.byName ?? "A member"} wrote the story “${row.title}”:`,
      title: row.title,
      line: `A new story. ${row.byName ?? "A member"} wrote it.`,
      url: `${site}/stories/${row.id}`,
    });
  }

  const recipes = await db
    .select({ id: recipe.id, title: recipe.title, by: recipe.createdBy, byName: account.name })
    .from(recipe)
    .leftJoin(account, eq(account.id, recipe.createdBy))
    .where(and(isNull(recipe.removedAt), gte(recipe.createdAt, since), lt(recipe.createdAt, now)))
    .orderBy(asc(recipe.createdAt));
  for (const row of recipes) {
    news.push({
      by: row.by,
      text: `${row.byName ?? "A member"} added the recipe “${row.title}”:`,
      title: row.title,
      line: `A new recipe. ${row.byName ?? "A member"} added it.`,
      url: `${site}/recipes/${row.id}`,
    });
  }

  // The comments: one line for each member and each story, recipe or photo.
  const comments = await db
    .select({
      by: comment.createdBy,
      byName: account.name,
      storyId: comment.storyId,
      storyTitle: story.title,
      recipeId: comment.recipeId,
      recipeTitle: recipe.title,
      photoId: comment.photoId,
      photoAlbumId: photo.albumId,
      photoStoryId: photo.storyId,
      photoRecipeId: photo.recipeId,
      total: count(),
    })
    .from(comment)
    .leftJoin(account, eq(account.id, comment.createdBy))
    .leftJoin(story, eq(story.id, comment.storyId))
    .leftJoin(recipe, eq(recipe.id, comment.recipeId))
    .leftJoin(photo, eq(photo.id, comment.photoId))
    .where(
      and(
        gte(comment.createdAt, since),
        lt(comment.createdAt, now),
        or(
          and(isNotNull(comment.storyId), isNull(story.removedAt)),
          and(isNotNull(comment.recipeId), isNull(recipe.removedAt)),
          and(isNotNull(comment.photoId), isNull(photo.removedAt)),
        ),
      ),
    )
    .groupBy(
      comment.createdBy,
      account.name,
      comment.storyId,
      story.title,
      comment.recipeId,
      recipe.title,
      comment.photoId,
      photo.albumId,
      photo.storyId,
      photo.recipeId,
    );
  for (const row of comments) {
    const wrote = `${row.byName ?? "A member"} wrote ${many(row.total, "comment", "comments")}`;
    const line = `${many(row.total, "new comment", "new comments")} from ${row.byName ?? "a member"}.`;
    news.push(
      row.storyId !== null
        ? {
            by: row.by,
            text: `${wrote} on the story “${row.storyTitle}”:`,
            title: row.storyTitle ?? "A story",
            line,
            url: `${site}/stories/${row.storyId}`,
          }
        : row.recipeId !== null
          ? {
              by: row.by,
              text: `${wrote} on the recipe “${row.recipeTitle}”:`,
              title: row.recipeTitle ?? "A recipe",
              line,
              url: `${site}/recipes/${row.recipeId}`,
            }
          : {
              by: row.by,
              text: `${wrote} on a photo:`,
              title: "A photo",
              line,
              url: `${site}${photoPageOf({
                id: row.photoId ?? "",
                albumId: row.photoAlbumId,
                storyId: row.photoStoryId,
                recipeId: row.photoRecipeId,
              })}`,
            },
    );
  }

  const people = await db
    .select({ by: treeChange.accountId, byName: account.name, total: count() })
    .from(treeChange)
    .leftJoin(account, eq(account.id, treeChange.accountId))
    .where(
      and(
        eq(treeChange.entity, "person"),
        isNull(treeChange.before),
        isNotNull(treeChange.after),
        isNull(treeChange.undoneAt),
        gte(treeChange.createdAt, since),
        lt(treeChange.createdAt, now),
      ),
    )
    .groupBy(treeChange.accountId, account.name);
  for (const row of people) {
    news.push({
      by: row.by,
      text: `${row.byName ?? "A member"} added ${many(row.total, "person", "people")} to the family tree:`,
      title: "The family tree",
      line: `${many(row.total, "new person", "new people")}. ${row.byName ?? "A member"} added them.`,
      url: `${site}/tree`,
    });
  }

  const joined = await db
    .select({ id: account.id, name: account.name })
    .from(account)
    .where(and(gte(account.createdAt, since), lt(account.createdAt, now)))
    .orderBy(asc(account.createdAt));
  for (const row of joined) {
    news.push({
      by: row.id,
      text: `${row.name} joined the site.`,
      title: row.name,
      line: "A new member of the site.",
    });
  }

  // The events of the next week are for each member. They are not news, so they do not start an email.
  const today = now.toISOString().slice(0, 10);
  const soon = await db
    .select()
    .from(event)
    .where(and(isNull(event.removedAt), gt(event.date, today), lte(event.date, addDays(today, 7))))
    .orderBy(asc(event.date), asc(event.time));
  const coming = soon.map((row) => ({
    text: `${row.title}, ${eventWhenWords(row)}:`,
    title: row.title,
    line: row.place === "" ? eventWhenWords(row) : `${eventWhenWords(row)}. ${row.place}`,
    url: `${site}/events/${row.id}`,
  }));
  return { news, coming };
}

/**
 * Sends the weekly email: what is new on the site from the last week.
 * A member does not read about their own work. A member with nothing to read gets no email,
 * and a member who stopped the weekly email gets none.
 * Gives the number of emails.
 */
export async function sendDigest(
  { db, mailer, config }: Pick<Services, "db" | "mailer" | "config">,
  now = new Date(),
) {
  if (now.getUTCDay() !== DIGEST_DAY || now.getUTCHours() < FIRST_HOUR) {
    return 0;
  }
  const [before] = await db
    .select({ name: family.name, sentAt: family.digestSentAt })
    .from(family)
    .where(isNotNull(family.setupCompletedAt));
  if (before === undefined) {
    return 0;
  }
  // The mark comes first, so a second server process does not send the email again.
  const marked = await db
    .update(family)
    .set({ digestSentAt: now })
    .where(
      or(isNull(family.digestSentAt), lt(family.digestSentAt, new Date(now.getTime() - 6 * DAY))),
    )
    .returning({ id: family.id });
  if (marked.length === 0) {
    return 0;
  }
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  const since = before.sentAt !== null && before.sentAt > weekAgo ? before.sentAt : weekAgo;
  const { news, coming } = await newsOf({ db, config }, since, now);
  if (news.length === 0) {
    return 0;
  }

  const members = await db
    .select({ id: account.id, email: account.email })
    .from(account)
    .where(and(eq(account.digestMail, true), lt(account.createdAt, now)));
  let sent = 0;
  for (const member of members) {
    const forMember = news.filter((one) => one.by !== member.id);
    if (forMember.length === 0) {
      continue;
    }
    await mailer.send(
      digestMail({
        to: member.email,
        siteName: before.name,
        news: forMember,
        coming,
        siteUrl: config.publicUrl,
        settingsUrl: `${config.publicUrl}/you`,
      }),
    );
    sent += 1;
  }
  return sent;
}
