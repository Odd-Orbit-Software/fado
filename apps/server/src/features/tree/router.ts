import {
  displayName,
  milestoneFieldsSchema,
  parentKindSchema,
  partialDateSchema,
  partnershipKindSchema,
  personFieldsSchema,
  type RelationTo,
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
  personMilestone,
  photoPerson,
  recipe,
  recipeVersion,
  story,
  storyVersion,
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

async function getMilestone(tx: Pick<Tx, "select">, id: string) {
  const [row] = await tx.select().from(personMilestone).where(eq(personMilestone.id, id));
  if (row === undefined) {
    throw new TRPCError({ code: "NOT_FOUND", message: "This date does not exist." });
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

/**
 * Removes the links from parents to one child as one change. The people stay on the tree.
 * An admin lock on one of the people stops a member. Gives the id of the action.
 */
async function removeParents(tx: Tx, member: AccountRow, childId: string, parentIds: string[]) {
  const child = await getPerson(tx, childId);
  assertCanChange(member, child);
  const found = [];
  for (const parentId of new Set(parentIds)) {
    const [before] = await tx
      .select()
      .from(parentLink)
      .where(and(eq(parentLink.parentId, parentId), eq(parentLink.childId, childId)));
    if (before === undefined) {
      throw new TRPCError({ code: "NOT_FOUND", message: "The tree does not have this link." });
    }
    const parent = await getPerson(tx, parentId);
    assertCanChange(member, parent);
    found.push({ before, parent });
  }
  const names = found.map(({ parent }) => displayName(parent)).join(" and ");
  const action = startAction(
    tx,
    member.id,
    found.length === 1
      ? `removed the link from the parent ${names} to ${displayName(child)}`
      : `removed the links from the parents ${names} to ${displayName(child)}`,
  );
  for (const { before } of found) {
    await tx
      .delete(parentLink)
      .where(and(eq(parentLink.parentId, before.parentId), eq(parentLink.childId, childId)));
    await record(action, "parentLink", before, null);
  }
  return action.actionId;
}

const coupleInput = z.object({ personId: z.uuid(), partnerId: z.uuid() });

/** Gets a couple and its two people. An admin lock on one of them stops a member. */
async function getCouple(tx: Tx, member: AccountRow, input: z.infer<typeof coupleInput>) {
  const a = await getPerson(tx, input.personId);
  const b = await getPerson(tx, input.partnerId);
  assertCanChange(member, a);
  assertCanChange(member, b);
  const [personAId, personBId] = [a.id, b.id].sort() as [string, string];
  const [before] = await tx
    .select()
    .from(partnership)
    .where(and(eq(partnership.personAId, personAId), eq(partnership.personBId, personBId)));
  if (before === undefined) {
    throw new TRPCError({ code: "NOT_FOUND", message: "The tree does not have this couple." });
  }
  return { before, a, b };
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

/** Joins `personId` to the person of the relation, as a parent, a partner or a child. */
async function addRelation(action: Action, personId: string, relation: RelationTo) {
  if (relation.as === "child") {
    for (const parentId of new Set([relation.of, relation.otherParent])) {
      if (parentId !== undefined) {
        await addParentLink(action, { parentId, childId: personId, kind: relation.kind });
      }
    }
  } else if (relation.as === "parent") {
    await addParentLink(action, { parentId: personId, childId: relation.of, kind: relation.kind });
  } else {
    await addPartnership(action, {
      personId: relation.of,
      partnerId: personId,
      kind: relation.kind,
    });
  }
}

export const treeRouter = router({
  /** The whole tree. A family tree is small, so the browser gets all of it in one answer. */
  get: memberProcedure.query(async ({ ctx }) => {
    const [people, parentLinks, partnerships, milestones] = await Promise.all([
      ctx.db.select().from(person),
      ctx.db.select().from(parentLink),
      ctx.db.select().from(partnership),
      ctx.db
        .select({
          id: personMilestone.id,
          personId: personMilestone.personId,
          date: personMilestone.date,
          text: personMilestone.text,
        })
        .from(personMilestone)
        .orderBy(personMilestone.date, personMilestone.createdAt),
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
      /** The dates that members added to the lives of people. */
      milestones,
    };
  }),

  /** Adds a date to the life of a person, for example "Moved to Dublin". An undo removes it. */
  addMilestone: memberProcedure
    .input(z.object({ personId: z.uuid(), fields: milestoneFieldsSchema }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const owner = await getPerson(tx, input.personId);
        assertCanChange(ctx.account, owner);
        const action = startAction(
          tx,
          ctx.account.id,
          `added a date to the life of ${displayName(owner)}`,
        );
        const [created] = await tx
          .insert(personMilestone)
          .values({ personId: owner.id, ...input.fields, addedBy: ctx.account.id })
          .returning();
        if (created === undefined) {
          throw new TRPCError({ code: "INTERNAL_SERVER_ERROR" });
        }
        await record(action, "personMilestone", null, created);
        return { id: created.id, actionId: action.actionId };
      }),
    ),

  /** Changes a date in the life of a person. An undo puts the earlier date back. */
  updateMilestone: memberProcedure
    .input(z.object({ id: z.uuid(), fields: milestoneFieldsSchema }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const before = await getMilestone(tx, input.id);
        const owner = await getPerson(tx, before.personId);
        assertCanChange(ctx.account, owner);
        const action = startAction(
          tx,
          ctx.account.id,
          `changed a date in the life of ${displayName(owner)}`,
        );
        const [after] = await tx
          .update(personMilestone)
          .set({ ...input.fields, updatedAt: new Date() })
          .where(eq(personMilestone.id, input.id))
          .returning();
        await record(action, "personMilestone", before, after ?? null);
        return { actionId: action.actionId };
      }),
    ),

  /** Removes a date from the life of a person. An undo puts it back. */
  removeMilestone: memberProcedure.input(idInput).mutation(({ ctx, input }) =>
    ctx.db.transaction(async (tx) => {
      const before = await getMilestone(tx, input.id);
      const owner = await getPerson(tx, before.personId);
      assertCanChange(ctx.account, owner);
      const action = startAction(
        tx,
        ctx.account.id,
        `removed a date from the life of ${displayName(owner)}`,
      );
      await tx.delete(personMilestone).where(eq(personMilestone.id, input.id));
      await record(action, "personMilestone", before, null);
      return { actionId: action.actionId };
    }),
  ),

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

        if (input.relation !== undefined) {
          await addRelation(action, created.id, input.relation);
        }
        return { id: created.id, actionId: action.actionId };
      }),
    ),

  /** Joins a person who is on the tree to a second person, as a parent, a partner or a child. */
  linkPerson: memberProcedure
    .input(z.object({ personId: z.uuid(), relation: relationToSchema }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const one = await getPerson(tx, input.personId);
        const of = await getPerson(tx, input.relation.of);
        const action = startAction(
          tx,
          ctx.account.id,
          `made ${displayName(one)} a ${input.relation.as} of ${displayName(of)}`,
        );
        await addRelation(action, one.id, input.relation);
        return { actionId: action.actionId };
      }),
    ),

  /**
   * Joins two entries of the same person. `keepId` stays. The family, the files, the photos and
   * the stories of `otherId` go to it. An empty fact of the entry that stays gets the fact of
   * the other entry. Then the other entry goes off the tree.
   */
  mergePeople: memberProcedure
    .input(z.object({ keepId: z.uuid(), otherId: z.uuid() }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        if (input.keepId === input.otherId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Choose a different entry." });
        }
        const keep = await getPerson(tx, input.keepId);
        const other = await getPerson(tx, input.otherId);
        assertCanChange(ctx.account, keep);
        assertCanChange(ctx.account, other);

        // Two people in one line of the family, or two partners, are not one person.
        const line = await tx.execute(sql`
          with recursive descendant(id) as (
            select ${keep.id}::uuid
            union
            select ${parentLink.childId} from ${parentLink}
              join descendant on ${parentLink.parentId} = descendant.id
          ), ancestor(id) as (
            select ${keep.id}::uuid
            union
            select ${parentLink.parentId} from ${parentLink}
              join ancestor on ${parentLink.childId} = ancestor.id
          )
          select 1 from descendant where id = ${other.id}::uuid
          union all
          select 1 from ancestor where id = ${other.id}::uuid
          limit 1`);
        const links = await tx
          .select()
          .from(parentLink)
          .where(or(eq(parentLink.parentId, other.id), eq(parentLink.childId, other.id)));
        const couples = await tx
          .select()
          .from(partnership)
          .where(or(eq(partnership.personAId, other.id), eq(partnership.personBId, other.id)));
        const isCouple = couples.some(
          (couple) => couple.personAId === keep.id || couple.personBId === keep.id,
        );
        if (line.rows.length > 0 || isCouple) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: `${displayName(keep)} and ${displayName(other)} are relatives on the tree, so they are not the same person.`,
          });
        }

        const action = startAction(
          tx,
          ctx.account.id,
          `joined two entries of ${displayName(keep)}`,
        );

        // An empty fact gets the fact of the other entry. A death in one entry is a death in the two.
        const filled = {
          familyName: keep.familyName ?? other.familyName,
          birthFamilyName: keep.birthFamilyName ?? other.birthFamilyName,
          knownAs: keep.knownAs ?? other.knownAs,
          sex: keep.sex ?? other.sex,
          birthDate: keep.birthDate ?? other.birthDate,
          birthPlace: keep.birthPlace ?? other.birthPlace,
          deathDate: keep.deathDate ?? other.deathDate,
          deathPlace: keep.deathPlace ?? other.deathPlace,
          isLiving: keep.isLiving && other.isLiving,
          photoPath: keep.photoPath ?? other.photoPath,
        };
        const [after] = await tx
          .update(person)
          .set({ ...filled, updatedAt: new Date() })
          .where(eq(person.id, keep.id))
          .returning();
        await record(action, "person", keep, after ?? null);

        // The links of the other entry go to the entry that stays.
        const mine = await tx
          .select()
          .from(parentLink)
          .where(or(eq(parentLink.parentId, keep.id), eq(parentLink.childId, keep.id)));
        let birthParents = mine.filter(
          (link) => link.childId === keep.id && link.kind === "birth",
        ).length;
        for (const link of links) {
          await record(action, "parentLink", link, null);
          const moved = {
            parentId: link.parentId === other.id ? keep.id : link.parentId,
            childId: link.childId === other.id ? keep.id : link.childId,
            kind: link.kind,
          };
          const has = mine.some(
            (one) => one.parentId === moved.parentId && one.childId === moved.childId,
          );
          // A person has two birth parents at most. A link that makes a third does not move.
          const isThird = moved.kind === "birth" && moved.childId === keep.id && birthParents >= 2;
          if (has || isThird) {
            continue;
          }
          await tx
            .delete(parentLink)
            .where(
              and(eq(parentLink.parentId, link.parentId), eq(parentLink.childId, link.childId)),
            );
          const [created] = await tx.insert(parentLink).values(moved).returning();
          await record(action, "parentLink", null, created ?? null);
          if (moved.childId === keep.id && moved.kind === "birth") {
            birthParents += 1;
          }
        }
        for (const couple of couples) {
          await record(action, "partnership", couple, null);
          const partnerId = couple.personAId === other.id ? couple.personBId : couple.personAId;
          const [personAId, personBId] = [keep.id, partnerId].sort() as [string, string];
          await tx.delete(partnership).where(eq(partnership.id, couple.id));
          const { id: _id, ...facts } = couple;
          const [created] = await tx
            .insert(partnership)
            .values({ ...facts, personAId, personBId })
            .onConflictDoNothing()
            .returning();
          if (created !== undefined) {
            await record(action, "partnership", null, created);
          }
        }
        const files = await tx.select().from(personFile).where(eq(personFile.personId, other.id));
        for (const file of files) {
          const [moved] = await tx
            .update(personFile)
            .set({ personId: keep.id })
            .where(eq(personFile.id, file.id))
            .returning();
          await record(action, "personFile", file, moved ?? null);
        }
        const dates = await tx
          .select()
          .from(personMilestone)
          .where(eq(personMilestone.personId, other.id));
        for (const date of dates) {
          const [moved] = await tx
            .update(personMilestone)
            .set({ personId: keep.id })
            .where(eq(personMilestone.id, date.id))
            .returning();
          await record(action, "personMilestone", date, moved ?? null);
        }
        await tx.update(account).set({ personId: keep.id }).where(eq(account.personId, other.id));

        // The photos, the stories and the recipes have the id of the person and no link in the database.
        await tx.execute(sql`
          delete from ${photoPerson} where ${photoPerson.personId} = ${other.id}::uuid
            and ${photoPerson.photoId} in (
              select ${photoPerson.photoId} from ${photoPerson}
              where ${photoPerson.personId} = ${keep.id}::uuid
            )`);
        await tx
          .update(photoPerson)
          .set({ personId: keep.id })
          .where(eq(photoPerson.personId, other.id));
        for (const table of [story, storyVersion]) {
          await tx.execute(sql`
            update ${table} set
              mentions = replace(mentions::text, ${other.id}, ${keep.id})::jsonb,
              also_people = replace(also_people::text, ${other.id}, ${keep.id})::jsonb
            where mentions::text like ${`%${other.id}%`} or also_people::text like ${`%${other.id}%`}`);
        }

        // The recipes of the person become the recipes of the person who stays.
        for (const table of [recipe, recipeVersion]) {
          await tx.update(table).set({ personId: keep.id }).where(eq(table.personId, other.id));
        }

        await tx.delete(person).where(eq(person.id, other.id));
        await record(action, "person", other, null);
        return { actionId: action.actionId };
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

  /**
   * Changes the facts of a couple: married or not, the day of the start and the day of the end.
   * The day of the start of a married couple is the day of the wedding.
   */
  setCouple: memberProcedure
    .input(
      coupleInput.extend({
        kind: partnershipKindSchema,
        startDate: partialDateSchema.nullable(),
        endDate: partialDateSchema.nullable(),
      }),
    )
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => {
        const { before, a, b } = await getCouple(tx, ctx.account, input);
        if (
          input.startDate !== null &&
          input.endDate !== null &&
          // Two dates can have different detail, for example "1959" and "1959-09-12".
          input.endDate < input.startDate.slice(0, input.endDate.length)
        ) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "The end is before the start. Make sure that the two dates are correct.",
          });
        }
        const action = startAction(
          tx,
          ctx.account.id,
          `changed the facts of ${displayName(a)} and ${displayName(b)} as a couple`,
        );
        const [after] = await tx
          .update(partnership)
          .set({ kind: input.kind, startDate: input.startDate, endDate: input.endDate })
          .where(eq(partnership.id, before.id))
          .returning();
        await record(action, "partnership", before, after ?? null);
        return { actionId: action.actionId };
      }),
    ),

  /** Removes the link between two partners. The two people and their children stay on the tree. */
  removeCouple: memberProcedure.input(coupleInput).mutation(({ ctx, input }) =>
    ctx.db.transaction(async (tx) => {
      const { before, a, b } = await getCouple(tx, ctx.account, input);
      const action = startAction(
        tx,
        ctx.account.id,
        `removed the link between the partners ${displayName(a)} and ${displayName(b)}`,
      );
      await tx.delete(partnership).where(eq(partnership.id, before.id));
      await record(action, "partnership", before, null);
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
      const dates = await tx
        .select()
        .from(personMilestone)
        .where(eq(personMilestone.personId, input.id));
      for (const date of dates) {
        await record(action, "personMilestone", date, null);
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
      ctx.db.transaction(async (tx) => ({
        actionId: await removeParents(tx, ctx.account, input.childId, [input.parentId]),
      })),
    ),

  /** Removes a child from one parent or from more, as one change. This also removes a sibling. */
  removeParents: memberProcedure
    .input(z.object({ childId: z.uuid(), parentIds: z.array(z.uuid()).min(1).max(8) }))
    .mutation(({ ctx, input }) =>
      ctx.db.transaction(async (tx) => ({
        actionId: await removeParents(tx, ctx.account, input.childId, input.parentIds),
      })),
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
