import { access } from "node:fs/promises";
import path from "node:path";
import { displayName, PRODUCT_NAME, storyPeople, writeGedcom } from "@app/shared";
import { asc, isNull } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import { ZipFile } from "yazl";
import {
  account,
  album,
  comment,
  event,
  eventAnswer,
  family,
  personFile,
  personMilestone,
  photo,
  photoPerson,
  recipe,
  recipeStory,
  recording,
  story,
} from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "../auth/sessions.ts";
import { readTree } from "./gedcom.ts";

/** A name for a folder or a file that each computer accepts. */
export function fileName(text: string, fallback: string) {
  const clean = Array.from(text.normalize("NFC"), (letter) =>
    /[<>:"/\\|?*]/.test(letter) || letter.charCodeAt(0) < 32 ? " " : letter,
  )
    .join("")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "")
    .slice(0, 80)
    .trim();
  return clean === "" ? fallback : clean;
}

/** Gives each name one time. A second "Peg Daly" becomes "Peg Daly (2)". */
function oneTime() {
  const used = new Map<string, number>();
  return (name: string) => {
    const key = name.toLocaleLowerCase();
    const count = (used.get(key) ?? 0) + 1;
    used.set(key, count);
    return count === 1 ? name : `${name} (${count})`;
  };
}

const README = (familyName: string, day: string) => `${familyName}
Export of ${day}

This file has all that the family put on the site.

family-tree.ged   The family tree. Programs for genealogy can read this file.
people/           One folder for each person who has a picture or files.
photos/           One folder for each album, with its photos.
stories/          One folder for each story, with its text, its photos and its recordings.
recipes/          One folder for each recipe, with its text, its photos and its recordings.
data/             The same data as JSON files, for a program.

The photos are the copies that the site made. The site did not keep the original files.
The file does not have passwords. It does not have the things that members removed.
`;

/**
 * Adds the route that gives all the data of the family as one ZIP file.
 * Only an admin gets it, because it has the email address of each member.
 */
export function registerExportRoute(app: FastifyInstance, services: Services) {
  const { db, config } = services;
  const mediaRoot = path.resolve(config.mediaDir);

  app.get("/api/export", async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    const member = token === undefined ? null : await findAccountBySessionToken(db, token);
    if (member === null) {
      return reply.code(401).send({ error: "Sign in first." });
    }
    if (member.role !== "admin") {
      return reply.code(403).send({ error: "Only an admin can export the data of the family." });
    }

    const [site] = await db.select().from(family).limit(1);
    const tree = await readTree(db);
    const [members, albums, photos, tags, stories, events, answers, files, recordings, comments] =
      await Promise.all([
        db.select().from(account).orderBy(asc(account.createdAt)),
        db.select().from(album).where(isNull(album.removedAt)).orderBy(asc(album.createdAt)),
        db.select().from(photo).where(isNull(photo.removedAt)).orderBy(asc(photo.seq)),
        db.select().from(photoPerson).orderBy(asc(photoPerson.createdAt)),
        db.select().from(story).where(isNull(story.removedAt)).orderBy(asc(story.createdAt)),
        db.select().from(event).where(isNull(event.removedAt)).orderBy(asc(event.date)),
        db.select().from(eventAnswer),
        db.select().from(personFile).orderBy(asc(personFile.createdAt)),
        db
          .select()
          .from(recording)
          .where(isNull(recording.removedAt))
          .orderBy(asc(recording.createdAt)),
        db.select().from(comment).orderBy(asc(comment.createdAt)),
      ]);
    const recipes = await db
      .select()
      .from(recipe)
      .where(isNull(recipe.removedAt))
      .orderBy(asc(recipe.title), asc(recipe.createdAt));
    const recipeLinks = await db.select().from(recipeStory);
    /** The comments on a photo, on a story or on a recipe, the oldest first. */
    const commentsOn = (key: "photoId" | "storyId" | "recipeId", id: string) =>
      comments
        .filter((one) => one[key] === id)
        .map((one) => ({ text: one.body, writtenBy: by(one.createdBy), writtenAt: one.createdAt }));
    const nameOf = new Map(members.map((one) => [one.id, one.name]));
    const by = (id: string | null) => (id === null ? null : (nameOf.get(id) ?? null));
    const peopleIn = Map.groupBy(tags, (tag) => tag.photoId);

    const zip = new ZipFile();
    /** Adds a file of the media folder, if the folder still has it. Gives the name in the ZIP file, or null. */
    const addMedia = async (from: string, to: string) => {
      const real = path.join(mediaRoot, from);
      if (!real.startsWith(mediaRoot + path.sep)) {
        return null;
      }
      try {
        await access(real);
      } catch {
        return null;
      }
      // The pictures are already small files, so the ZIP file does not compress them again.
      zip.addFile(real, to, { compress: false });
      return to;
    };
    const addJson = (name: string, data: unknown) =>
      zip.addBuffer(Buffer.from(`${JSON.stringify(data, null, 2)}\n`), `data/${name}.json`);
    const photoRows = async (rows: typeof photos, folder: string) => {
      const out = [];
      for (const [index, row] of rows.entries()) {
        const number = String(index + 1).padStart(3, "0");
        out.push({
          id: row.id,
          file: await addMedia(row.path, `${folder}/${number}.webp`),
          width: row.width,
          height: row.height,
          caption: row.caption,
          people: (peopleIn.get(row.id) ?? []).map((tag) => tag.personId),
          comments: commentsOn("photoId", row.id),
          addedBy: by(row.addedBy),
          addedAt: row.createdAt,
        });
      }
      return out;
    };

    const day = new Date().toISOString().slice(0, 10);
    const familyName = site?.name ?? "The family";
    zip.addBuffer(Buffer.from(README(familyName, day)), "README.txt");
    zip.addBuffer(Buffer.from(writeGedcom(tree, PRODUCT_NAME)), "family-tree.ged");
    addJson("family", {
      name: familyName,
      exportedAt: new Date(),
      program: PRODUCT_NAME,
      crest: site?.crestPath == null ? null : await addMedia(site.crestPath, "crest.webp"),
    });
    addJson(
      "members",
      members.map((one) => ({
        id: one.id,
        name: one.name,
        email: one.email,
        phone: one.phone,
        address: one.address,
        role: one.role,
        personId: one.personId,
        joinedAt: one.createdAt,
      })),
    );

    const personFolder = oneTime();
    const filesOf = Map.groupBy(files, (file) => file.personId);
    const datesOf = Map.groupBy(
      await db.select().from(personMilestone).orderBy(asc(personMilestone.date)),
      (one) => one.personId,
    );
    const people = [];
    for (const one of tree.people as ((typeof tree.people)[number] & {
      photoPath?: string | null;
    })[]) {
      const mine = filesOf.get(one.id) ?? [];
      const folder =
        one.photoPath == null && mine.length === 0
          ? null
          : `people/${personFolder(fileName(displayName(one), "Person"))}`;
      const fileNames = oneTime();
      const { photoPath, ...facts } = one;
      people.push({
        ...facts,
        picture:
          folder === null || photoPath == null
            ? null
            : await addMedia(photoPath, `${folder}/picture.webp`),
        files: await Promise.all(
          mine.map(async (file) => ({
            name: file.name,
            file: await addMedia(
              file.path,
              `${folder}/${fileNames(fileName(file.name, "File"))}${path.extname(file.path)}`,
            ),
            addedBy: by(file.addedBy),
            addedAt: file.createdAt,
          })),
        ),
        /** The dates that members added to the life, for example "Moved to Dublin". */
        dates: (datesOf.get(one.id) ?? []).map((date) => ({
          date: date.date,
          text: date.text,
          addedBy: by(date.addedBy),
        })),
      });
    }
    addJson("people", people);
    addJson("parent-links", tree.parentLinks);
    addJson("partnerships", tree.partnerships);

    const albumFolder = oneTime();
    const albumRows = [];
    for (const one of albums) {
      const year = one.date === null ? "" : ` (${one.date.slice(0, 4)})`;
      const folder = `photos/${albumFolder(fileName(`${one.name}${year}`, "Album"))}`;
      albumRows.push({
        id: one.id,
        name: one.name,
        date: one.date,
        madeBy: by(one.createdBy),
        madeAt: one.createdAt,
        photos: await photoRows(
          photos.filter((row) => row.albumId === one.id),
          folder,
        ),
      });
    }
    addJson("albums", albumRows);

    const storyFolder = oneTime();
    const storyRows = [];
    for (const one of stories) {
      const year = one.date === null ? "" : `${one.date.slice(0, 4)} - `;
      const folder = `stories/${storyFolder(fileName(`${year}${one.title}`, "Story"))}`;
      const head = [one.title, one.date ?? "", by(one.createdBy) ?? ""].filter(
        (part) => part !== "",
      );
      zip.addBuffer(Buffer.from(`${head.join("\n")}\n\n${one.body}\n`), `${folder}/story.txt`);
      storyRows.push({
        id: one.id,
        title: one.title,
        date: one.date,
        text: one.body,
        linkedNames: one.mentions,
        people: storyPeople(one),
        writtenBy: by(one.createdBy),
        writtenAt: one.createdAt,
        changedAt: one.updatedAt,
        photos: await photoRows(
          photos.filter((row) => row.storyId === one.id),
          folder,
        ),
        recordings: await Promise.all(
          recordings
            .filter((row) => row.storyId === one.id)
            .map(async (row, index) => ({
              name: row.name,
              file: await addMedia(
                row.path,
                `${folder}/recording-${index + 1}${path.extname(row.path)}`,
              ),
              addedBy: by(row.addedBy),
              addedAt: row.createdAt,
            })),
        ),
        comments: commentsOn("storyId", one.id),
      });
    }
    addJson("stories", storyRows);

    const recipeFolder = oneTime();
    const recipeRows = [];
    const personName = new Map(tree.people.map((one) => [one.id, displayName(one)]));
    for (const one of recipes) {
      const folder = `recipes/${recipeFolder(fileName(one.title, "Recipe"))}`;
      const of = one.personId === null ? null : (personName.get(one.personId) ?? null);
      const text = [
        one.title,
        ...(of === null ? [] : [`The recipe of ${of}`]),
        ...(one.serves === "" ? [] : [`Makes: ${one.serves}`]),
        ...(one.note === "" ? [] : ["", one.note]),
        "",
        "Ingredients",
        ...one.ingredients.map((line) => `- ${line}`),
        "",
        "Steps",
        ...one.steps.map((line, index) => `${index + 1}. ${line}`),
      ];
      zip.addBuffer(Buffer.from(`${text.join("\n")}\n`), `${folder}/recipe.txt`);
      recipeRows.push({
        id: one.id,
        title: one.title,
        personId: one.personId,
        person: of,
        note: one.note,
        makes: one.serves,
        ingredients: one.ingredients,
        steps: one.steps,
        /** The ids of the stories that the recipe is part of. */
        stories: recipeLinks.filter((row) => row.recipeId === one.id).map((row) => row.storyId),
        writtenBy: by(one.createdBy),
        writtenAt: one.createdAt,
        changedAt: one.updatedAt,
        photos: await photoRows(
          photos.filter((row) => row.recipeId === one.id),
          folder,
        ),
        recordings: await Promise.all(
          recordings
            .filter((row) => row.recipeId === one.id)
            .map(async (row, index) => ({
              name: row.name,
              file: await addMedia(
                row.path,
                `${folder}/recording-${index + 1}${path.extname(row.path)}`,
              ),
              addedBy: by(row.addedBy),
              addedAt: row.createdAt,
            })),
        ),
        comments: commentsOn("recipeId", one.id),
      });
    }
    addJson("recipes", recipeRows);

    const answersOf = Map.groupBy(answers, (answer) => answer.eventId);
    addJson(
      "events",
      events.map((one) => ({
        id: one.id,
        name: one.title,
        date: one.date,
        time: one.time,
        place: one.place,
        details: one.details,
        addedBy: by(one.createdBy),
        answers: (answersOf.get(one.id) ?? []).map((answer) => ({
          member: by(answer.accountId),
          going: answer.going,
        })),
      })),
    );
    zip.end();

    return reply
      .header("content-type", "application/zip")
      .header("content-disposition", `attachment; filename="family-export-${day}.zip"`)
      .header("cache-control", "no-store")
      .send(zip.outputStream);
  });
}
