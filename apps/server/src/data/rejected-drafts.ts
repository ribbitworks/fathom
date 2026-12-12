// SPDX-License-Identifier: Apache-2.0

// Rejecting drafts: each goes back to its makers as their own private changes, for the approver's
// reason, and nobody else sees it any more. Part of the data access layer.

import { inChunks, privateChanges, userRoles, users } from "@fathom/db";
import { type DraftKind, type Tier } from "@fathom/shared";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { type Actor, actorWith } from "../access.ts";
import { changesBetween, type Change, type Transaction } from "./changes.ts";
import {
  draftMakers,
  everything,
  type Maker,
  readGranted,
} from "./draft-makers.ts";
import { asDraft, type Draft, type Recorded } from "./draft-records.ts";
import {
  deleteDrafts,
  keepGivenBack,
  readDrafts,
  setRejection,
} from "./drafts.ts";
import { columnTiersNow, draftsNotSeenWhole } from "./change-history.ts";
import { readDraftNow, type DraftNow } from "./draft-now.ts";
import { readColumnTables } from "./history-visibility.ts";
import { changedTogether } from "./person-fields.ts";
import { recordTakingBack } from "./private-withdrawals.ts";

// The fields of each kind that change together, so go back to one maker.
const togetherOf = new Map<DraftKind, readonly (readonly string[])[]>([
  ["person", changedTogether],
]);

// Whose each value of a draft of the kind given is: each maker with the values they put in it, by
// the rule a rejection gives them back by.
export const valuesOf = (
  recordType: DraftKind,
  draft: Pick<Draft, "action" | "fields">,
  maker: GivenMaker | undefined,
  receives?: (userId: string) => boolean,
): Map<string, Recorded> =>
  givenBackTo(draft, maker, receives, togetherOf.get(recordType) ?? []);

type GivenMaker = Pick<Maker, "fieldEditorIds" | "editorIds" | "firstEditorId">;

// Whom a rejected draft goes back to, with the fields each gets, among the makers who may have it
// back: each the fields they last changed, with those that change together, such as a manager and
// its day, going to whichever of their editors changed one last, and to whoever changed the draft
// last any field nobody is named for, such as one Fathom set. An addition goes whole to whoever
// added it, and a removal to whoever removed it. None where no such account made it.
export function givenBackTo(
  draft: Pick<Draft, "action" | "fields">,
  maker: GivenMaker | undefined,
  receives: (userId: string) => boolean = () => true,
  together: readonly (readonly string[])[] = [],
): Map<string, Recorded> {
  const editors = (maker?.editorIds ?? []).filter(
    (editor): editor is string => editor !== null && receives(editor),
  );
  const last = editors.at(-1);
  if (maker === undefined || last === undefined) return new Map();
  if (draft.action === "created") {
    const adder = maker.firstEditorId;
    return new Map([
      [adder !== null && receives(adder) ? adder : last, draft.fields],
    ]);
  }
  if (draft.action === "deleted") return new Map([[last, draft.fields]]);
  const ownerOf = new Map(
    Object.keys(draft.fields).map((field) => {
      const editor = maker.fieldEditorIds.get(field);
      return [field, editor != null && receives(editor) ? editor : last];
    }),
  );
  for (const group of together) {
    const held = group.filter((field) => ownerOf.has(field));
    const latest = held
      .map((field) => ownerOf.get(field) as string)
      .sort(
        (one, other) => editors.lastIndexOf(other) - editors.lastIndexOf(one),
      )
      .at(0);
    for (const field of held) ownerOf.set(field, latest as string);
  }
  const given = new Map<string, Recorded>();
  for (const [field, value] of Object.entries(draft.fields)) {
    const owner = ownerOf.get(field) as string;
    given.set(owner, { ...given.get(owner), [field]: value });
  }
  return given;
}

// A maker's own private change once a rejection gives them fields back: their later private change
// to a field stands over what comes back, and one of another action, or that holds its whole draft,
// stands as it is.
export function withGivenBack(
  action: Draft["action"],
  fields: Recorded,
  kept: typeof privateChanges.$inferSelect | undefined,
): Pick<Draft, "action" | "fields"> {
  if (kept === undefined) return { action, fields };
  const own = Object.keys(kept.startedFrom);
  if (kept.action !== action || action !== "changed" || own.length === 0) {
    return { action: kept.action as Draft["action"], fields: kept.fields };
  }
  return {
    action,
    fields: {
      ...fields,
      ...Object.fromEntries(
        Object.entries(kept.fields).filter(([field]) => own.includes(field)),
      ),
    },
  };
}

// Of the users given, those whose accounts are deactivated, who can no longer have a draft back.
async function readDeactivated(
  transaction: Transaction,
  userIds: readonly string[],
): Promise<Set<string>> {
  const found = new Set<string>();
  for (const chunk of inChunks([...userIds])) {
    for (const { id } of await transaction
      .select({ id: users.id })
      .from(users)
      .where(and(inArray(users.id, chunk), isNotNull(users.deactivatedAt)))) {
      found.add(id);
    }
  }
  return found;
}

// The roles each user given holds.
async function readHeldRoles(
  transaction: Transaction,
  userIds: readonly string[],
): Promise<Map<string, string[]>> {
  const held = new Map<string, string[]>();
  for (const chunk of inChunks([...new Set(userIds)])) {
    for (const { userId, roleId } of await transaction
      .select({ userId: userRoles.userId, roleId: userRoles.roleId })
      .from(userRoles)
      .where(inArray(userRoles.userId, chunk))) {
      held.set(userId, [...(held.get(userId) ?? []), roleId]);
    }
  }
  return held;
}

// The changes a maker's private change set records for what a rejection gives back: each field
// from its live value, or the whole record added or removed.
function givenBackChanges(
  recordType: DraftKind,
  id: string,
  draft: Pick<Draft, "action" | "fields">,
  live: Recorded | undefined,
  tierOf: (field: string) => Tier,
): Change[] {
  const fields = Object.keys(draft.fields);
  if (draft.action === "created") {
    return changesBetween(
      recordType,
      id,
      "created",
      undefined,
      draft.fields,
      fields,
      tierOf,
    );
  }
  if (draft.action === "deleted") {
    return changesBetween(
      recordType,
      id,
      "deleted",
      live,
      undefined,
      // Only a live record is drafted to be removed.
      Object.keys(live as Recorded),
      tierOf,
    );
  }
  return changesBetween(
    recordType,
    id,
    "changed",
    live,
    { ...live, ...draft.fields },
    fields,
    tierOf,
  );
}

interface Giving {
  id: string;
  userId: string;
  action: Draft["action"];
  fields: Recorded;
}

// The records whose drafts some maker given part back doesn't see whole, by the history's rules,
// which then stay rejected where they stand: neither a value nor a reason that may repeat one goes
// to a maker who can't see it. Each maker is judged as the role they last changed the record as
// while they still hold it, or else, as with none recorded, such as the seed's, as every role they
// hold.
async function notSeenWhole(
  transaction: Transaction,
  actor: Actor,
  recordType: DraftKind,
  giving: readonly Giving[],
  draftNow: DraftNow,
): Promise<Set<string>> {
  const held = await readHeldRoles(
    transaction,
    giving.map(({ userId }) => userId),
  );
  const rolesOf = ({ id, userId }: Giving) => {
    const roleId = draftNow.roleOf(id, userId);
    const holds = held.get(userId) ?? [];
    return roleId !== null && holds.includes(roleId) ? [roleId] : holds;
  };
  const granted = await readGranted(transaction, [
    ...new Set(giving.flatMap(rolesOf)),
  ]);
  const tables =
    recordType === "field"
      ? await readColumnTables(
          transaction,
          giving.map(({ id }) => id),
        )
      : new Map();
  const judged = new Map<
    string,
    { userId: string; roles: string[]; ids: string[] }
  >();
  for (const one of giving) {
    const roles = rolesOf(one);
    const key = `${one.userId} ${roles.join(" ")}`;
    const same = judged.get(key) ?? { userId: one.userId, roles, ids: [] };
    same.ids.push(one.id);
    judged.set(key, same);
  }
  const unseen = new Set<string>();
  const tierNow = columnTiersNow(transaction);
  for (const { userId, roles, ids } of judged.values()) {
    const [onlyRole = null, ...others] = roles;
    const maker = actorWith(
      { id: userId, name: "", email: "" },
      // Every role asked for is read.
      roles.flatMap((roleId) => granted.get(roleId) as string[]),
      others.length === 0 ? onlyRole : null,
      actor.dataClasses,
    );
    const notSeen = await draftsNotSeenWhole(
      transaction,
      maker,
      new Map(ids.map((id) => [id, draftNow.changesOf(id)])),
      tables,
      tierNow,
    );
    for (const id of notSeen) unseen.add(id);
  }
  return unseen;
}

// Rejects the published drafts of the records of one kind given for a reason: each goes back to its
// makers as their own private changes, rejected for it, and the published draft goes. A draft stays
// published, rejected, where no account that may have it back made it, or where a maker it would go
// back to doesn't see all of it.
export async function rejectedIn(
  transaction: Transaction,
  actor: Actor,
  recordType: DraftKind,
  ids: readonly string[],
  reason: string,
  liveOf: (id: string) => Recorded | undefined,
): Promise<void> {
  const published = await readDrafts(transaction, recordType, ids);
  const found = ids.filter((id) => published.has(id));
  // The published draft's makers only: the approver's own private changes are not part of it.
  const makers = await draftMakers(
    transaction,
    recordType,
    found,
    everything,
    actor,
    new Set(),
  );
  const deactivated = await readDeactivated(transaction, [
    ...new Set(
      [...makers.values()].flatMap(({ editorIds }) =>
        editorIds.filter((editor): editor is string => editor !== null),
      ),
    ),
  ]);
  const draftNow = await readDraftNow(transaction, recordType, found);
  const receives = (userId: string) => !deactivated.has(userId);
  const giving: Giving[] = [];
  for (const id of found) {
    const draft = published.get(id) as Draft;
    for (const [userId, fields] of valuesOf(
      recordType,
      draft,
      makers.get(id),
      receives,
    )) {
      giving.push({ id, userId, action: draft.action, fields });
    }
  }
  const unseen = await notSeenWhole(
    transaction,
    actor,
    recordType,
    giving,
    draftNow,
  );
  const going = giving.filter(({ id }) => !unseen.has(id));
  const goingIds = [...new Set(going.map(({ id }) => id))];
  await deleteDrafts(transaction, recordType, goingIds);
  const before = new Map<string, typeof privateChanges.$inferSelect>();
  for (const chunk of inChunks(goingIds)) {
    for (const row of await transaction
      .select()
      .from(privateChanges)
      .where(
        and(
          eq(privateChanges.recordType, recordType),
          inArray(privateChanges.recordId, chunk),
        ),
      )) {
      before.set(`${row.recordId} ${row.userId}`, row);
    }
  }
  await keepGivenBack(
    transaction,
    recordType,
    going.map(({ id, userId, action, fields }) => {
      const kept = before.get(`${id} ${userId}`);
      return {
        userId,
        id,
        fields,
        draft: withGivenBack(action, fields, kept),
        kept,
        live: liveOf(id),
      };
    }),
    reason,
  );
  // One change set for each record given back, so each is submitted apart, as the role its maker
  // last changed it as, with the access history taking the values back writes once for each maker and
  // role.
  const sets = new Map<
    string,
    { userId: string; roleId: string | null; given: Giving[] }
  >();
  for (const one of going) {
    const roleId = draftNow.roleOf(one.id, one.userId);
    const key = `${one.userId} ${String(roleId)}`;
    const set = sets.get(key) ?? { userId: one.userId, roleId, given: [] };
    set.given.push(one);
    sets.set(key, set);
  }
  for (const { userId, roleId, given } of sets.values()) {
    await recordTakingBack(
      transaction,
      { userId, roleId },
      given.map(({ id, action, fields }) => ({
        kind: "given-back" as const,
        changes: asDraft(
          givenBackChanges(
            recordType,
            id,
            { action, fields },
            liveOf(id),
            draftNow.tierOf(id),
          ),
        ),
      })),
    );
  }
  const goneIds = new Set(goingIds);
  await setRejection(
    transaction,
    recordType,
    ids.filter((id) => !goneIds.has(id)),
    { state: "rejected", reason },
  );
}

// Of the records given, each maker's that a rejection has given back to them, as "user kind id".
export async function readGivenBack(
  transaction: Transaction,
  refs: readonly { recordType: string; recordId: string }[],
): Promise<Set<string>> {
  const found = new Set<string>();
  for (const chunk of inChunks([...refs])) {
    for (const { userId, recordType, recordId } of await transaction
      .select({
        userId: privateChanges.userId,
        recordType: privateChanges.recordType,
        recordId: privateChanges.recordId,
      })
      .from(privateChanges)
      .where(
        and(
          isNotNull(privateChanges.reason),
          or(
            ...chunk.map((ref) =>
              and(
                eq(privateChanges.recordType, ref.recordType),
                eq(privateChanges.recordId, ref.recordId),
              ),
            ),
          ),
        ),
      )) {
      found.add(`${userId} ${recordType} ${recordId}`);
    }
  }
  return found;
}
