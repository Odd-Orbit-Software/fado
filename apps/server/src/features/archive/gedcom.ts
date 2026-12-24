import { randomUUID } from "node:crypto";
import { PRODUCT_NAME, readGedcom, writeGedcom } from "@app/shared";
import { asc } from "drizzle-orm";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import type { Database } from "../../db/client.ts";
import { parentLink, partnership, person, treeChange } from "../../db/schema.ts";
import type { Services } from "../../trpc/trpc.ts";
import { findAccountBySessionToken, SESSION_COOKIE } from "../auth/sessions.ts";

export const MAX_GEDCOM_BYTES = 30 * 1024 * 1024;
/** The database gets the rows of an import in parts of this size. */
const PART = 500;

/**
 * Changes the bytes of a GEDCOM file to text. The file says which characters it uses.
 * `isOldSet` is true for ANSEL, a set of characters that only old programs use:
 * the letters with accents of such a file can be wrong.
 */
export function decodeGedcom(bytes: Buffer) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder("utf-16le").decode(bytes), isOldSet: false };
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder("utf-16be").decode(bytes), isOldSet: false };
  }
  const start = bytes.subarray(0, 4096).toString("latin1");
  const named = /^\s*1\s+CHAR\s+(\S+)/m.exec(start)?.[1]?.toUpperCase() ?? "";
  if (named === "ANSEL" || named === "ANSI" || named === "IBMPC") {
    return { text: new TextDecoder("windows-1252").decode(bytes), isOldSet: named !== "ANSI" };
  }
  return { text: new TextDecoder("utf-8").decode(bytes), isOldSet: false };
}

const parts = <T>(rows: T[]) =>
  Array.from({ length: Math.ceil(rows.length / PART) }, (_, index) =>
    rows.slice(index * PART, (index + 1) * PART),
  );

/** The whole tree, as the browser gets it, for a GEDCOM file. */
export async function readTree(db: Pick<Database, "select">) {
  const [people, parentLinks, partnerships] = await Promise.all([
    db.select().from(person).orderBy(asc(person.createdAt), asc(person.id)),
    db.select().from(parentLink),
    db.select().from(partnership),
  ]);
  return { people, parentLinks, partnerships } as Parameters<typeof writeGedcom>[0];
}

/** Adds the routes that read a GEDCOM file into the tree and that give the tree as a GEDCOM file. */
export function registerGedcomRoutes(app: FastifyInstance, services: Services) {
  const { db } = services;

  async function memberOf(request: FastifyRequest, reply: FastifyReply) {
    const token = request.cookies[SESSION_COOKIE];
    const member = token === undefined ? null : await findAccountBySessionToken(db, token);
    if (member === null) {
      await reply.code(401).send({ error: "Sign in first." });
    }
    return member;
  }

  // Each member sees the whole tree, so each member can get it as a file.
  app.get("/api/tree/gedcom", async (request, reply) => {
    if ((await memberOf(request, reply)) === null) {
      return reply;
    }
    return reply
      .header("content-type", "text/plain; charset=utf-8")
      .header("content-disposition", 'attachment; filename="family-tree.ged"')
      .header("cache-control", "no-store")
      .send(writeGedcom(await readTree(db), PRODUCT_NAME));
  });

  app.register(async (scope) => {
    scope.addContentTypeParser(
      ["application/octet-stream", "text/plain"],
      { parseAs: "buffer", bodyLimit: MAX_GEDCOM_BYTES },
      (_request, body, done) => done(null, body),
    );

    /**
     * Reads a GEDCOM file. With `?check=1` the answer says what the file has, and the tree does not change.
     * Without it, each person of the file goes on the tree. The import is one action in the history
     * of the tree, so one undo removes all of it.
     */
    scope.post("/api/tree/gedcom", async (request, reply) => {
      const member = await memberOf(request, reply);
      if (member === null) {
        return reply;
      }
      if (member.role !== "admin") {
        return reply.code(403).send({ error: "Only an admin can add a GEDCOM file to the tree." });
      }
      if (!Buffer.isBuffer(request.body)) {
        return reply.code(415).send({ error: "Send a GEDCOM file." });
      }
      const { text, isOldSet } = decodeGedcom(request.body);
      let file: ReturnType<typeof readGedcom>;
      try {
        file = readGedcom(text, new Date().getFullYear());
      } catch (error) {
        return reply.code(415).send({ error: error instanceof Error ? error.message : "" });
      }
      const facts = {
        people: file.people.length,
        couples: file.partnerships.length,
        noName: file.noName,
        isOldSet,
      };
      if ((request.query as { check?: string }).check !== undefined) {
        const onTree = await db.$count(person);
        return { ...facts, onTree };
      }

      const idOf = new Map(file.people.map((one) => [one.ref, randomUUID()]));
      const id = (ref: string) => idOf.get(ref) as string;
      const actionId = randomUUID();
      const summary =
        file.people.length === 1
          ? "added 1 person from a GEDCOM file"
          : `added ${file.people.length} people from a GEDCOM file`;
      await db.transaction(async (tx) => {
        const history = (entity: "person" | "parentLink" | "partnership", rows: unknown[]) =>
          tx.insert(treeChange).values(
            rows.map((after) => ({
              actionId,
              accountId: member.id,
              entity,
              before: null,
              after,
              summary,
            })),
          );
        for (const part of parts(file.people)) {
          const rows = await tx
            .insert(person)
            .values(part.map(({ ref, ...fields }) => ({ ...fields, id: id(ref) })))
            .returning();
          await history("person", rows);
        }
        for (const part of parts(file.parentLinks)) {
          const rows = await tx
            .insert(parentLink)
            .values(
              part.map((link) => ({
                parentId: id(link.parentRef),
                childId: id(link.childRef),
                kind: link.kind,
              })),
            )
            .returning();
          await history("parentLink", rows);
        }
        for (const part of parts(file.partnerships)) {
          const rows = await tx
            .insert(partnership)
            .values(
              part.map((couple) => {
                // The database keeps the two people of a couple in the order of their ids.
                const [personAId, personBId] = [id(couple.aRef), id(couple.bRef)].sort() as [
                  string,
                  string,
                ];
                return {
                  personAId,
                  personBId,
                  kind: couple.kind,
                  startDate: couple.startDate,
                  endDate: couple.endDate,
                };
              }),
            )
            .returning();
          await history("partnership", rows);
        }
      });
      return { ...facts, actionId };
    });
  });
}
