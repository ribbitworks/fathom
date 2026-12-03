// SPDX-License-Identifier: Apache-2.0

// Who made each draft and what every read of one says about it, the refusal of an approval of
// drafts the approver changed, and the rule for who may discard a draft that every kind starts
// from. Part of the data access layer.

import {
  changes,
  changeSets,
  type Database,
  drafts,
  inChunks,
  privateChanges,
  rolePermissions,
  roles,
  users,
} from "@fathom/db";
import {
  draftsChangedBy,
  inCountedOrder,
  type DraftKind,
  endsDraft,
  draftKey,
  draftKeyParts,
  type Tier,
  withImplied,
} from "@fathom/shared";
import { and, eq, inArray, not, or, type SQL, sql } from "drizzle-orm";
import { type Actor, storedTier } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import { kindsWhere, listedKinds, makerKinds } from "./change-set-kinds.ts";
import type { Draft } from "./draft-records.ts";
import { closedByGone } from "./gone-sets.ts";
import {
  madeInOrder,
  publishedInOrder,
  timesOf,
  whenPublished,
} from "./history-order.ts";

const discardRefusal = "Only someone who changed this draft can discard it.";

export interface Maker {
  madeBy: string | null;
  // The role the last maker was acting as, null for Fathom itself.
  madeAs: string | null;
  madeAt: Date;
  // Everyone who changed the draft, by name, first to last, null for Fathom itself.
  editors: (string | null)[];
  // Who last changed each field of the draft, by field as the change history names it.
  fieldEditors: Map<string, string | null>;
  // Whether the viewer changed the draft since it was last approved or discarded, and their role
  // does not let them approve their own, so another approver must approve it.
  needsOtherApprover: boolean;
  // Whether the viewer changed the draft since it was last approved or discarded.
  changedByUser: boolean;
}

// For readers who see every field of a draft, such as those of lists and columns, which are
// General.
export const everything = () => true;

const publishedNext = kindsWhere((rules) => rules.publishedNext);
const endingOpen = listedKinds(({ endsOpen }) => endsOpen);
const resetting = kindsWhere(({ resetsMakers }) => resetsMakers);

// The change sets holding a user's unpublished changes since they last discarded them all, which
// publishing publishes; those before are discarded, so are never published, and so is one that
// changed a record gone, whose changes to it were withdrawn with it.
export function openChangeSets(userId: string): SQL {
  return and(
    eq(changeSets.private, true),
    eq(changeSets.madeBy, userId),
    inArray(changeSets.kind, publishedNext),
    sql`${changeSets.madeAt} > coalesce((SELECT max(withdrawn.made_at) FROM fathom.change_sets AS withdrawn WHERE withdrawn.made_by = ${userId} AND withdrawn.kind IN (${endingOpen})), '-infinity')`,
    not(closedByGone),
  ) as SQL;
}

// Why a user may not discard a draft, or undefined when they may: only one who changed it since it
// was last approved or discarded discards it, since others who disagree reject it.
export const ownDiscardRefusal = (
  changedByUser: boolean,
): string | undefined => (changedByUser ? undefined : discardRefusal);

// The marks a draft carries for the viewer: whether they may discard it, and, where they changed it
// and may not approve their own, that another approver must.
export const viewerMarks = (
  maker: Maker | undefined,
  discardable: boolean,
) => ({
  ...(discardable ? { discardable: true } : {}),
  ...(maker?.needsOtherApprover === true ? { needsOtherApprover: true } : {}),
});

// The marks of a draft of a kind outside the plan's records, which only the rule for everyone's
// drafts decides.
export const ownMarks = (maker: Maker | undefined) =>
  viewerMarks(
    maker,
    ownDiscardRefusal(maker?.changedByUser === true) === undefined,
  );

// Who last changed each field of a draft, by the name the reader knows it by, which is the field's
// own unless keyOf names it otherwise.
export const fieldEditorsOf = (
  maker: Maker | undefined,
  fields: readonly string[],
  keyOf: (field: string) => string = (field) => field,
): Record<string, string | null> =>
  Object.fromEntries(
    fields.map((field) => [
      keyOf(field),
      maker?.fieldEditors.get(field) ?? null,
    ]),
  );

// Who last changed a draft, with the role they acted as and when, as every read of one names them.
export const madeOf = (maker: Maker | undefined) => ({
  madeBy: maker?.madeBy ?? null,
  madeAs: maker?.madeAs ?? null,
  madeAt: maker?.madeAt.toISOString() ?? null,
});

// What every read of a draft sends after what the draft changes, in one order for every kind. A read
// whose reader may not see the whole draft says so with reasonShown, asked only of a rejection.
export function draftStanding(
  draft: Pick<Draft, "state" | "reason" | "unpublished">,
  maker: Maker | undefined,
  {
    reasonShown = () => true,
    marks = ownMarks(maker),
  }: {
    reasonShown?: () => boolean;
    marks?: ReturnType<typeof viewerMarks>;
  } = {},
) {
  return {
    state: draft.state,
    ...(draft.state === "rejected" && draft.reason !== null && reasonShown()
      ? { reason: draft.reason }
      : {}),
    ...(draft.unpublished === true ? { unpublished: true as const } : {}),
    ...madeOf(maker),
    editors: maker?.editors ?? [],
    ...marks,
  };
}

// The changes to the records given, of one kind, that tell who changed each draft, in the order they
// were made: changes to drafts and the approvals and discards that end them, published, and the
// viewer's own unpublished changes to the records they still hold them for, which their drafts hold.
async function draftHistory(
  reader: Pick<Database, "select">,
  recordType: DraftKind,
  chunk: readonly string[],
  viewer: Actor,
) {
  const ownRows = await reader
    .select({ id: privateChanges.recordId })
    .from(privateChanges)
    .where(
      and(
        eq(privateChanges.recordType, recordType),
        eq(privateChanges.userId, viewer.user.id),
        inArray(privateChanges.recordId, [...chunk]),
      ),
    );
  const own = new Set(ownRows.map(({ id }) => id));
  const rows = await reader
    .select({
      recordId: changes.recordId,
      field: changes.field,
      tier: changes.tier,
      draft: changes.draft,
      kind: changeSets.kind,
      keepsDraft: changes.keepsDraft,
      unpublished: changeSets.private,
      madeBy: users.name,
      madeAs: roles.name,
      makerId: changeSets.madeBy,
      // When others could first see it, as the order counts it.
      madeAt: whenPublished,
      id: changes.id,
      ...timesOf,
    })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .leftJoin(users, eq(users.id, changeSets.madeBy))
    .leftJoin(roles, eq(roles.id, changeSets.madeAsRoleId))
    .where(
      and(
        eq(changes.recordType, recordType),
        inArray(changes.recordId, [...chunk]),
        or(eq(changes.draft, true), inArray(changeSets.kind, resetting)),
        or(eq(changeSets.private, false), openChangeSets(viewer.user.id)),
      ),
    )
    .orderBy(...madeInOrder);
  return inCountedOrder(rows, makerKinds).filter(
    (row) => !row.unpublished || own.has(row.recordId),
  );
}

// Who changed each record's draft, and when, from the changes to it the reader may see, so a hidden
// change reveals nothing: the latest, and everyone since the record's last draft was approved or
// discarded. Rejecting a draft, or sending it for approval again unchanged, does not change it.
// Unpublished changes count only for the viewer's own unpublished drafts, which hold them.
export async function draftMakers(
  reader: Pick<Database, "select">,
  recordType: DraftKind,
  ids: readonly string[],
  seen: (field: string, tier: Tier) => boolean,
  viewer: Actor,
): Promise<Map<string, Maker>> {
  const makers = new Map<string, Maker>();
  const approvesOwn = viewer.permissions.includes("drafts:approve-own");
  for (const chunk of inChunks([...ids])) {
    const counted = await draftHistory(reader, recordType, chunk, viewer);
    // The viewer's changes count whatever their tier, since they made them.
    const mine = draftsChangedBy(counted, viewer.user.id, makerKinds);
    for (const row of counted) {
      if (endsDraft(row, makerKinds)) {
        makers.delete(row.recordId);
        continue;
      }
      const recorded = storedTier(row.tier);
      if (
        makerKinds.changesNothing.has(row.kind) ||
        !seen(row.field, recorded)
      ) {
        continue;
      }
      const maker = makers.get(row.recordId);
      const editors = maker?.editors ?? [];
      makers.set(row.recordId, {
        madeBy: row.madeBy,
        madeAs: row.madeAs,
        madeAt: row.madeAt,
        editors: [
          ...editors.filter((editor) => editor !== row.madeBy),
          row.madeBy,
        ],
        fieldEditors: new Map(maker?.fieldEditors).set(row.field, row.madeBy),
        needsOtherApprover: !approvesOwn && mine.has(row.recordId),
        changedByUser: mine.has(row.recordId),
      });
    }
  }
  return makers;
}

// The identifiers of the records given, by kind, in chunks small enough for one statement each.
export function chunksByKind(
  records: readonly { recordType: string; recordId: string }[],
): [string, string[][]][] {
  const ids = new Map<string, string[]>();
  for (const { recordType, recordId } of records) {
    const kind = ids.get(recordType) ?? [];
    kind.push(recordId);
    ids.set(recordType, kind);
  }
  return [...ids].map(([recordType, kind]) => [recordType, inChunks(kind)]);
}

// Every draft waiting or rejected, by kind and record, so an approval can tell which it decided, or
// those of the records given.
export async function draftKeys(
  reader: Pick<Database, "select">,
  of?: readonly { recordType: string; recordId: string }[],
): Promise<Set<string>> {
  const keyed = (rows: readonly { recordType: string; recordId: string }[]) =>
    rows.map((row) => draftKey(row.recordType, row.recordId));
  const columns = { recordType: drafts.recordType, recordId: drafts.recordId };
  if (of === undefined) {
    return new Set(keyed(await reader.select(columns).from(drafts)));
  }
  const found = new Set<string>();
  for (const [recordType, chunks] of chunksByKind(of)) {
    for (const chunk of chunks) {
      const rows = await reader
        .select(columns)
        .from(drafts)
        .where(
          and(
            eq(drafts.recordType, recordType),
            inArray(drafts.recordId, chunk),
          ),
        );
      for (const key of keyed(rows)) found.add(key);
    }
  }
  return found;
}

// Refuses an approval that applied drafts the approver changed since each was last approved or
// discarded, of any kind, those approved with the drafts asked for included, unless their role lets
// them approve their own. Given the drafts the approval removed, before it is saved, so its own
// change set is not yet in the history.
export async function refuseOwnDrafts(
  reader: Pick<Database, "select">,
  actor: Actor,
  decided: readonly string[],
): Promise<void> {
  if (actor.permissions.includes("drafts:approve-own")) return;
  const byType = new Map<string, Set<string>>();
  for (const key of decided) {
    const { kind, id } = draftKeyParts(key);
    byType.set(kind, (byType.get(kind) ?? new Set()).add(id));
  }
  for (const [recordType, ids] of byType) {
    for (const chunk of inChunks([...ids])) {
      const rows = await reader
        .select({
          recordId: changes.recordId,
          draft: changes.draft,
          kind: changeSets.kind,
          makerId: changeSets.madeBy,
          keepsDraft: changes.keepsDraft,
          id: changes.id,
          ...timesOf,
        })
        .from(changes)
        .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
        .where(
          and(
            eq(changes.recordType, recordType),
            inArray(changes.recordId, chunk),
            eq(changeSets.private, false),
            or(
              and(
                eq(changes.draft, true),
                eq(changeSets.madeBy, actor.user.id),
              ),
              inArray(changeSets.kind, resetting),
            ),
          ),
        )
        .orderBy(...madeInOrder);
      if (
        draftsChangedBy(
          inCountedOrder(rows, makerKinds),
          actor.user.id,
          makerKinds,
        ).size > 0
      ) {
        throw new ForbiddenError(
          "Drafts changed by the approver need another approver",
        );
      }
    }
  }
}

// Whether the actor changed a draft since it was last approved or discarded, their own unpublished
// changes to it counting; never for a draft only Fathom itself changed.
export async function changedByActor(
  reader: Pick<Database, "select">,
  actor: Actor,
  recordType: DraftKind,
  id: string,
): Promise<boolean> {
  const history = await draftHistory(reader, recordType, [id], actor);
  return draftsChangedBy(history, actor.user.id, makerKinds).has(id);
}

// The permissions of whoever last changed each record's draft, as the role they acted as grants
// them, read once for every record given. A change Fathom made itself was made as no role, so grants
// none.
export async function readDraftAuthors(
  reader: Pick<Database, "select">,
  recordType: DraftKind,
  ids: readonly string[],
): Promise<Map<string, Pick<Actor, "permissions">>> {
  const roleOf = new Map<string, string | null>();
  for (const chunk of inChunks([...ids])) {
    const rows = await reader
      .select({ recordId: changes.recordId, roleId: changeSets.madeAsRoleId })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .where(
        and(
          eq(changes.recordType, recordType),
          eq(changes.draft, true),
          inArray(changes.recordId, chunk),
          // Changes nobody else sees yet are no part of the draft decided.
          eq(changeSets.private, false),
        ),
      )
      .orderBy(...publishedInOrder);
    for (const { recordId, roleId } of rows) roleOf.set(recordId, roleId);
  }
  const granted = new Map<string | null, string[]>(
    [...new Set(roleOf.values())].map((roleId) => [roleId, []]),
  );
  const roleIds = [...granted.keys()].filter(
    (roleId): roleId is string => roleId !== null,
  );
  for (const chunk of inChunks(roleIds)) {
    for (const { roleId, permission } of await reader
      .select({
        roleId: rolePermissions.roleId,
        permission: rolePermissions.permission,
      })
      .from(rolePermissions)
      .where(inArray(rolePermissions.roleId, chunk))) {
      (granted.get(roleId) as string[]).push(permission);
    }
  }
  return new Map(
    [...roleOf].map(([recordId, roleId]) => [
      recordId,
      { permissions: withImplied(granted.get(roleId) as string[]) },
    ]),
  );
}
