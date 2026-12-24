import {
  displayName,
  parentKindSchema,
  partnershipKindSchema,
  personFieldsSchema,
  relationToSchema,
} from "@app/shared";
import { TRPCError } from "@trpc/server";
import { and, desc, eq, max, min, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  account,
  parentLink,
  partnership,
  person,
  personFile,
  treeChange,
} from "../../db/schema.ts";
import { type AccountRow, adminProcedure, memberProcedure, router } from "../../trpc/trpc.ts";
import { fileUrlFor, pictureUrlFor } from "../media/person-url.ts";
import {
  type Action,
  type PersonRow,
  record,
  startAction,
  type Tx,
  undoAction,
} from "./changes.ts";

const idInput = z.object({ id: z.uuid() });

async function getPerson(tx: Pick<Tx, "select">, id: string) {
  const [row] = await tx.select().from(person).where(eq(person.id, id));
  if (row === undefined) {
    throw new TRPCError({ code: "NOT_FOUND", message: "This person is not on the tree." });
  }
  return row;
}

function assertCanChange(member: AccountRow, row: PersonRow) {
  if (row.lockedAt !== null && member.role !== "admin") {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `An admin locked ${displayName(row)}. Ask an admin to make this change.`,
    });
  }
}

async function addParentLink(
  action: Action,
  link: { parentId: string; childId: string; kind: z.infer<typeof parentKindSchema> },
) {
  const { tx } = action;
  if (link.parentId === link.childId) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "A person cannot be their own parent." });
  }
  const parent = await getPerson(tx, link.parentId);
  const child = await getPerson(tx, link.childId);

  // The parent must not be the child or a descendant of the child.
  const loop = await tx.execute(sql`
    with recursive descendant(id) as (
      select ${link.childId}::uuid
      union
      select ${parentLink.childId} from ${parentLink}
        join descendant on ${parentLink.parentId} = descendant.id
    )
    select 1 from descendant where id = ${link.parentId}::uuid limit 1`);
  if (loop.rows.length > 0) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${displayName(parent)} comes from ${displayName(child)} on the tree, so cannot also be a parent.`,
    });
  }

  const parents = await tx.select().from(parentLink).where(eq(parentLink.childId, link.childId));
  if (parents.some((row) => row.parentId === link.parentId)) {
    throw new TRPCError({ code: "CONFLICT", message: "The tree already has this link." });
  }
  if (link.kind === "birth" && parents.filter((row) => row.kind === "birth").length >= 2) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `${displayName(child)} already has two birth parents.`,
    });
  }
  const [created] = await tx.insert(parentLink).values(link).returning();
  await record(action, "parentLink", null, created ?? null);
}

async function addPartnership(
  action: Action,
  input: { personId: string; partnerId: string; kind: z.infer<typeof partnershipKindSchema> },
) {
  const { tx } = action;
  if (input.personId === input.partnerId) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "A person cannot be their own partner." });
  }
  await getPerson(tx, input.personId);
  await getPerson(tx, input.partnerId);
  const [personAId, personBId] = [input.personId, input.partnerId].sort() as [string, string];
  const [created] = await tx
    .insert(partnership)
    .values({ personAId, personBId, kind: input.kind })
    .onConflictDoNothing()
    .returning();
  if (created === undefined) {
    throw new TRPCError({ code: "CONFLICT", message: "The tree already has this couple." });
  }
  await record(action, "partnership", null, created);
  return created;
}

export const treeRouter = router({
  /** The whole tree. A family tree is small, so the browser gets all of it in one answer. */
  get: memberProcedure.query(async ({ ctx }) => {
    const [people, parentLinks, partnerships] = await Promise.all([
      ctx.db.select().from(person),
      ctx.db.select().from(parentLink),
      ctx.db.select().from(partnership),
    ]);
    return {
      /** The person who the member is, so the tree can show "your grandmother". */
      viewerPersonId: ctx.account.personId,
      people: people.map(({ lockedAt, photoPath, ...rest }) => ({
        ...rest,
        isLocked: lockedAt !== null,
        /** The address of the picture of the person. Null when the person has no picture. */
        pictureUrl: pictureUrlFor(rest.id, photoPath),
      })),
      parentLinks,
      partnerships,
    };
  }),

  /** Adds a person. `relation` joins the new person to a person who is already on the tree. */
  addPerson: memberProcedure
    .input(z.object({ fields: personFieldsSchema, relation: relationToSchema.optional() }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const action = startAction(tx, ctx.account.id, `added ${displayName(input.fields)}`);
        const [created] = await tx.insert(person).values(input.fields).returning();
        if (created === undefined) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        }
        await record(action, "person", null, created);

        const { relation } = input;
        if (relation?.as === "child") {
          for (const parentId of new Set([relation.of, relation.otherParent])) {
            if (parentId !== undefined) {
              await addParentLink(action, { parentId, childId: created.id, kind: relation.kind });
            }
          }
        } else if (relation?.as === "parent") {
          await addParentLink(action, {
            parentId: created.id,
            childId: relation.of,
            kind: relation.kind,
          });
        } else if (relation?.as === "partner") {
          await addPartnership(action, {
            personId: relation.of,
            partnerId: created.id,
            kind: relation.kind,
          });
        }
        return { id: created.id, actionId: action.actionId };
      }),
    ),

  updatePerson: memberProcedure
    .input(idInput.extend({ fields: personFieldsSchema }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const before = await getPerson(tx, input.id);
        assertCanChange(ctx.account, before);
        const action = startAction(tx, ctx.account.id, `changed ${displayName(input.fields)}`);
        const [after] = await tx
          .update(person)
          .set({ ...input.fields, updatedAt: new Date() })
          .where(eq(person.id, input.id))
          .returning();
        await record(action, "person", before, after ?? null);
        return { actionId: action.actionId };
      }),
    ),

  /** Removes a person and the links of that person. An undo puts them back. */
  removePerson: memberProcedure.input(idInput).mutation(({ ctx, input }) =>
    ctx.db.transaction(async (tx) => {
      const before = await getPerson(tx, input.id);
      assertCanChange(ctx.account, before);
      const action = startAction(tx, ctx.account.id, `removed ${displayName(before)}`);
      const links = await tx
        .select()
        .from(parentLink)
        .where(or(eq(parentLink.parentId, input.id), eq(parentLink.childId, input.id)));
      const couples = await tx
        .select()
        .from(partnership)
        .where(or(eq(partnership.personAId, input.id), eq(partnership.personBId, input.id)));
      for (const link of links) {
        await record(action, "parentLink", link, null);
      }
      for (const couple of couples) {
        await record(action, "partnership", couple, null);
      }
      const files = await tx.select().from(personFile).where(eq(personFile.personId, input.id));
      for (const file of files) {
        await record(action, "personFile", file, null);
      }
      const members = await tx
        .select({ id: account.id })
        .from(account)
        .where(eq(account.personId, input.id));
      for (const member of members) {
        await record(action, "accountLink", { accountId: member.id, personId: input.id }, null);
      }
      // The database removes the links with the person.
      await tx.delete(person).where(eq(person.id, input.id));
      await record(action, "person", before, null);
      return { actionId: action.actionId };
    }),
  ),

  /** Removes the picture of a person. An undo shows it again. */
  removePicture: memberProcedure.input(idInput).mutation(({ ctx, input }) =>
    ctx.db.transaction(async (tx) => {
      const before = await getPerson(tx, input.id);
      assertCanChange(ctx.account, before);
      if (before.photoPath === null) {
        throw new TRPCError({ code: "CONFLICT", message: "This person has no picture." });
      }
      const action = startAction(
        tx,
        ctx.account.id,
        `removed the picture of ${displayName(before)}`,
      );
      const [after] = await tx
        .update(person)
        .set({ photoPath: null, updatedAt: new Date() })
        .where(eq(person.id, input.id))
        .returning();
      await record(action, "person", before, after ?? null);
      return { actionId: action.actionId };
    }),
  ),

  /** The files of one person, the oldest first. */
  files: memberProcedure.input(z.object({ personId: z.uuid() })).query(async ({ ctx, input }) => {
    const rows = await ctx.db
      .select({
        id: personFile.id,
        name: personFile.name,
        mime: personFile.mime,
        size: personFile.size,
        createdAt: personFile.createdAt,
        addedByName: account.name,
      })
      .from(personFile)
      .leftJoin(account, eq(personFile.addedBy, account.id))
      .where(eq(personFile.personId, input.personId))
      .orderBy(personFile.createdAt, personFile.id);
    return rows.map((row) => ({ ...row, url: fileUrlFor(row.id) }));
  }),

  /** Removes a file from a person. An undo puts it back. */
  removeFile: memberProcedure.input(idInput).mutation(({ ctx, input }) =>
    ctx.db.transaction(async (tx) => {
      const [file] = await tx.select().from(personFile).where(eq(personFile.id, input.id));
      if (file === undefined) {
        throw new TRPCError({ code: "NOT_FOUND", message: "This file does not exist." });
      }
      const owner = await getPerson(tx, file.personId);
      assertCanChange(ctx.account, owner);
      const action = startAction(tx, ctx.account.id, `removed a file from ${displayName(owner)}`);
      await tx.delete(personFile).where(eq(personFile.id, input.id));
      await record(action, "personFile", file, null);
      return { actionId: action.actionId };
    }),
  ),

  addParentLink: memberProcedure
    .input(
      z.object({ parentId: z.uuid(), childId: z.uuid(), kind: parentKindSchema.default("birth") }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const action = startAction(tx, ctx.account.id, "added a parent");
        await addParentLink(action, input);
        return { actionId: action.actionId };
      }),
    ),

  removeParentLink: memberProcedure
    .input(z.object({ parentId: z.uuid(), childId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const [removed] = await tx
          .delete(parentLink)
          .where(
            and(eq(parentLink.parentId, input.parentId), eq(parentLink.childId, input.childId)),
          )
          .returning();
        if (removed === undefined) {
          throw new TRPCError({ code: "NOT_FOUND", message: "The tree does not have this link." });
        }
        const action = startAction(tx, ctx.account.id, "removed a parent");
        await record(action, "parentLink", removed, null);
        return { actionId: action.actionId };
      }),
    ),

  addPartnership: memberProcedure
    .input(
      z.object({
        personId: z.uuid(),
        partnerId: z.uuid(),
        kind: partnershipKindSchema.default("married"),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const action = startAction(tx, ctx.account.id, "added a couple");
        const created = await addPartnership(action, input);
        return { id: created.id, actionId: action.actionId };
      }),
    ),

  removePartnership: memberProcedure.input(idInput).mutation(({ ctx, input }) =>
    ctx.db.transaction(async (tx) => {
      const [removed] = await tx
        .delete(partnership)
        .where(eq(partnership.id, input.id))
        .returning();
      if (removed === undefined) {
        throw new TRPCError({ code: "NOT_FOUND", message: "The tree does not have this couple." });
      }
      const action = startAction(tx, ctx.account.id, "removed a couple");
      await record(action, "partnership", removed, null);
      return { actionId: action.actionId };
    }),
  ),

  /** Locks a person, so that only an admin can change or remove them. */
  setLocked: adminProcedure
    .input(idInput.extend({ locked: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const updated = await ctx.db
        .update(person)
        .set({ lockedAt: input.locked ? new Date() : null })
        .where(eq(person.id, input.id))
        .returning({ id: person.id });
      if (updated.length === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "This person is not on the tree." });
      }
      return { done: true };
    }),

  /** Says which person on the tree the member is. Null removes the answer. */
  setMe: memberProcedure
    .input(z.object({ personId: z.uuid().nullable() }))
    .mutation(async ({ ctx, input }) => {
      if (input.personId !== null) {
        await getPerson(ctx.db, input.personId);
      }
      await ctx.db
        .update(account)
        .set({ personId: input.personId })
        .where(eq(account.id, ctx.account.id));
      return { done: true };
    }),

  /** The most recent actions on the tree, the newest first. */
  history: memberProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).default(30) }).optional())
    .query(async ({ ctx, input }) => {
      // One action can have many rows, for example a GEDCOM file with a thousand people.
      const newest = max(treeChange.seq);
      return ctx.db
        .select({
          actionId: treeChange.actionId,
          summary: min(treeChange.summary).mapWith(String),
          createdAt: min(treeChange.createdAt).mapWith((value) => new Date(value)),
          undoneAt: max(treeChange.undoneAt).mapWith((value) =>
            value === null ? null : new Date(value),
          ),
          byName: min(account.name),
        })
        .from(treeChange)
        .leftJoin(account, eq(treeChange.accountId, account.id))
        .groupBy(treeChange.actionId)
        .orderBy(desc(newest))
        .limit(input?.limit ?? 30);
    }),

  /** Reverses one action from the history. */
  undo: memberProcedure.input(z.object({ actionId: z.uuid() })).mutation(({ ctx, input }) =>
    ctx.db.transaction(async (tx) => {
      const changes = await tx
        .select({ before: treeChange.before, after: treeChange.after, entity: treeChange.entity })
        .from(treeChange)
        .where(eq(treeChange.actionId, input.actionId));
      for (const change of changes) {
        const row = (change.after ?? change.before) as { id?: string } | null;
        if (change.entity === "person" && row?.id !== undefined) {
          const [current] = await tx.select().from(person).where(eq(person.id, row.id));
          if (current !== undefined) {
            assertCanChange(ctx.account, current);
          }
        }
      }
      return { undone: await undoAction(tx, input.actionId) };
    }),
  ),
});
