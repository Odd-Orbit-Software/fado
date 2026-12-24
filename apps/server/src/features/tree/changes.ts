import { randomUUID } from "node:crypto";
import { TRPCError } from "@trpc/server";
import { and, eq, isNull } from "drizzle-orm";
import type { Database } from "../../db/client.ts";
import {
  account,
  parentLink,
  partnership,
  person,
  personFile,
  personMilestone,
  treeChange,
} from "../../db/schema.ts";

export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

export type PersonRow = typeof person.$inferSelect;
export type ParentLinkRow = typeof parentLink.$inferSelect;
export type PartnershipRow = typeof partnership.$inferSelect;
export type PersonFileRow = typeof personFile.$inferSelect;
export type PersonMilestoneRow = typeof personMilestone.$inferSelect;
/** The link from an account to the person on the tree who is that member. */
export type AccountLinkRow = { accountId: string; personId: string };

type Entity = (typeof treeChange.$inferSelect)["entity"];
type RowOf<E extends Entity> = E extends "person"
  ? PersonRow
  : E extends "parentLink"
    ? ParentLinkRow
    : E extends "partnership"
      ? PartnershipRow
      : E extends "personFile"
        ? PersonFileRow
        : E extends "personMilestone"
          ? PersonMilestoneRow
          : AccountLinkRow;

/** One action of a member. Each change that the action makes goes into the history together. */
export type Action = { tx: Tx; actionId: string; accountId: string; summary: string };

export function startAction(tx: Tx, accountId: string, summary: string): Action {
  return { tx, actionId: randomUUID(), accountId, summary };
}

/** Writes one change to the history. `before` is null for a new row. `after` is null for a removed row. */
export async function record<E extends Entity>(
  action: Action,
  entity: E,
  before: RowOf<E> | null,
  after: RowOf<E> | null,
) {
  await action.tx.insert(treeChange).values({
    actionId: action.actionId,
    accountId: action.accountId,
    entity,
    before,
    after,
    summary: action.summary,
  });
}

const CHANGED_LATER = new TRPCError({
  code: "CONFLICT",
  message: "Somebody changed this again later. Undo the later change first.",
});

const DATE_KEYS = ["createdAt", "updatedAt", "lockedAt"];

/** A row comes out of the history as JSON. This changes its date text back to dates. */
function revive<T>(row: unknown): T {
  const copy: Record<string, unknown> = { ...(row as Record<string, unknown>) };
  for (const key of DATE_KEYS) {
    if (typeof copy[key] === "string") {
      copy[key] = new Date(copy[key]);
    }
  }
  return copy as T;
}

const sameMoment = (a: Date, b: Date) => a.getTime() === b.getTime();

async function undoPersonChange(tx: Tx, before: PersonRow | null, after: PersonRow | null) {
  if (after === null) {
    if (before !== null) {
      await tx.insert(person).values(before);
    }
    return;
  }
  const [current] = await tx.select().from(person).where(eq(person.id, after.id));
  // The time of the last change shows if a later change touched the person.
  if (current === undefined || !sameMoment(current.updatedAt, after.updatedAt)) {
    throw CHANGED_LATER;
  }
  if (before === null) {
    await tx.delete(person).where(eq(person.id, after.id));
  } else {
    await tx.update(person).set(before).where(eq(person.id, after.id));
  }
}

async function undoParentLinkChange(
  tx: Tx,
  before: ParentLinkRow | null,
  after: ParentLinkRow | null,
) {
  if (after !== null) {
    await tx
      .delete(parentLink)
      .where(and(eq(parentLink.parentId, after.parentId), eq(parentLink.childId, after.childId)));
  }
  if (before !== null) {
    await tx.insert(parentLink).values(before).onConflictDoNothing();
  }
}

async function undoPartnershipChange(
  tx: Tx,
  before: PartnershipRow | null,
  after: PartnershipRow | null,
) {
  if (after !== null) {
    await tx.delete(partnership).where(eq(partnership.id, after.id));
  }
  if (before !== null) {
    await tx.insert(partnership).values(before).onConflictDoNothing();
  }
}

/** The bytes of a file stay in the media folder when a member removes the file, so the undo needs only the row. */
async function undoPersonFileChange(
  tx: Tx,
  before: PersonFileRow | null,
  after: PersonFileRow | null,
) {
  if (after !== null) {
    await tx.delete(personFile).where(eq(personFile.id, after.id));
  }
  if (before !== null) {
    await tx.insert(personFile).values(before).onConflictDoNothing();
  }
}

/** A date in the life of a person: the undo puts the row back as it was before the change. */
async function undoPersonMilestoneChange(
  tx: Tx,
  before: PersonMilestoneRow | null,
  after: PersonMilestoneRow | null,
) {
  if (after !== null) {
    await tx.delete(personMilestone).where(eq(personMilestone.id, after.id));
  }
  if (before !== null) {
    await tx.insert(personMilestone).values(before).onConflictDoNothing();
  }
}

/**
 * The database removes the link of an account when its person goes off the tree.
 * The undo puts the link back, unless the member chose a different person after that.
 */
async function undoAccountLinkChange(tx: Tx, before: AccountLinkRow | null) {
  if (before !== null) {
    await tx
      .update(account)
      .set({ personId: before.personId })
      .where(and(eq(account.id, before.accountId), isNull(account.personId)));
  }
}

/** Reverses each change of one action, the last change first. */
export async function undoAction(tx: Tx, actionId: string) {
  const changes = await tx
    .select()
    .from(treeChange)
    .where(eq(treeChange.actionId, actionId))
    .orderBy(treeChange.seq);
  if (changes.length === 0) {
    throw new TRPCError({ code: "NOT_FOUND", message: "This change does not exist." });
  }
  if (changes.some((change) => change.undoneAt !== null)) {
    throw new TRPCError({ code: "CONFLICT", message: "This change is already undone." });
  }
  try {
    // A person must exist before its links, so the order of the undo is the reverse of the action.
    for (const change of changes.toReversed()) {
      const before = change.before === null ? null : revive(change.before);
      const after = change.after === null ? null : revive(change.after);
      if (change.entity === "person") {
        await undoPersonChange(tx, before as PersonRow | null, after as PersonRow | null);
      } else if (change.entity === "parentLink") {
        await undoParentLinkChange(
          tx,
          before as ParentLinkRow | null,
          after as ParentLinkRow | null,
        );
      } else if (change.entity === "partnership") {
        await undoPartnershipChange(
          tx,
          before as PartnershipRow | null,
          after as PartnershipRow | null,
        );
      } else if (change.entity === "personFile") {
        await undoPersonFileChange(
          tx,
          before as PersonFileRow | null,
          after as PersonFileRow | null,
        );
      } else if (change.entity === "personMilestone") {
        await undoPersonMilestoneChange(
          tx,
          before as PersonMilestoneRow | null,
          after as PersonMilestoneRow | null,
        );
      } else {
        await undoAccountLinkChange(tx, before as AccountLinkRow | null);
      }
    }
  } catch (error) {
    if (error instanceof TRPCError) {
      throw error;
    }
    // For example, the undo of a removed link needs a person who is not on the tree any more.
    throw new TRPCError({
      code: "CONFLICT",
      message: "The tree changed too much to undo this. Make the change by hand.",
      cause: error,
    });
  }
  await tx
    .update(treeChange)
    .set({ undoneAt: new Date() })
    .where(eq(treeChange.actionId, actionId));
  return changes[0]?.summary ?? "";
}
