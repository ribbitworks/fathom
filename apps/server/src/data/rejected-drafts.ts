// SPDX-License-Identifier: Apache-2.0

// Rejecting drafts: each goes back to its makers as their own private changes, for the approver's
// reason, and nobody else sees it any more. Part of the data access layer.

import {
  changes,
  changeSets,
  inChunks,
  privateChanges,
  rolePermissions,
  userRoles,
  users,
} from "@fathom/db";
import {
  type DraftKind,
  mostSensitive,
  seesClass,
  type Tier,
  withImplied,
} from "@fathom/shared";
import { and, desc, eq, inArray, isNotNull } from "drizzle-orm";
import { type Actor, storedTier } from "../access.ts";
import {
  changesBetween,
  recordChangesAs,
  type Change,
  type Transaction,
} from "./changes.ts";
import { draftMakers, everything, type Maker } from "./draft-makers.ts";
import { asDraft, type Draft, type Recorded } from "./draft-records.ts";
import {
  deleteDrafts,
  keepUnpublished,
  readDrafts,
  setRejection,
} from "./drafts.ts";
import { changedTogether } from "./person-fields.ts";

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
  for (const together of changedTogether) {
    const held = together.filter((field) => ownerOf.has(field));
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

// What the history of the records' drafts says of them: the tier each field was last recorded at,
// whoever changed it, and the role each user last changed each record as.
interface DraftHistory {
  tierOf: (id: string) => (field: string) => Tier;
  roleOf: (id: string, userId: string) => string | null;
}

async function readDraftHistory(
  transaction: Transaction,
  recordType: DraftKind,
  ids: readonly string[],
): Promise<DraftHistory> {
  const tiers = new Map<string, Map<string, Tier>>();
  const roles = new Map<string, string | null>();
  for (const chunk of inChunks([...ids])) {
    const rows = await transaction
      .select({
        recordId: changes.recordId,
        field: changes.field,
        tier: changes.tier,
        madeBy: changeSets.madeBy,
        roleId: changeSets.madeAsRoleId,
      })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .where(
        and(
          eq(changes.recordType, recordType),
          inArray(changes.recordId, chunk),
          eq(changes.draft, true),
        ),
      )
      .orderBy(desc(changeSets.madeAt), desc(changes.id));
    for (const { recordId, field, tier, madeBy, roleId } of rows) {
      const fields = tiers.get(recordId) ?? new Map<string, Tier>();
      if (!fields.has(field)) fields.set(field, storedTier(tier));
      tiers.set(recordId, fields);
      const key = `${recordId} ${String(madeBy)}`;
      if (!roles.has(key)) roles.set(key, roleId);
    }
  }
  return {
    tierOf: (id) => {
      const fields = tiers.get(id) ?? new Map<string, Tier>();
      // A field the history never named, such as one Fathom set, is as sensitive as the most
      // sensitive the draft holds, rather than trusted to be General.
      const most = mostSensitive([...fields.values()]);
      return (field) => fields.get(field) ?? most;
    },
    roleOf: (id, userId) => roles.get(`${id} ${userId}`) ?? null,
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

// The permissions each role given grants.
async function readGranted(
  transaction: Transaction,
  roleIds: readonly string[],
): Promise<Map<string, string[]>> {
  const granted = new Map<string, string[]>(roleIds.map((id) => [id, []]));
  for (const chunk of inChunks([...roleIds])) {
    for (const { roleId, permission } of await transaction
      .select({
        roleId: rolePermissions.roleId,
        permission: rolePermissions.permission,
      })
      .from(rolePermissions)
      .where(inArray(rolePermissions.roleId, chunk))) {
      granted.get(roleId)?.push(permission);
    }
  }
  return granted;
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
      Object.keys(live ?? {}),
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

// What came back was the maker's own, so it starts from the live record, not from the published
// draft that is gone; a change kept whole starts from nothing, as it did.
function rebased(
  startedFrom: Recorded,
  fields: Recorded,
  live: Recorded | undefined,
): Recorded {
  if (Object.keys(startedFrom).length === 0) return startedFrom;
  return {
    ...startedFrom,
    ...Object.fromEntries(
      // The fields are the draft's own, just given back.
      // eslint-disable-next-line security/detect-object-injection
      Object.keys(fields).map((field) => [field, live?.[field] ?? null]),
    ),
  };
}

interface Giving {
  id: string;
  userId: string;
  action: Draft["action"];
  fields: Recorded;
}

// Rejects the published drafts of the records of one kind given for a reason: each goes back to its
// makers as their own private changes, rejected for it, and the published draft goes. A draft stays
// published, rejected, where no account that may have it back made it, or where whoever added its
// record would get back a value their role doesn't see.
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
  const history = await readDraftHistory(transaction, recordType, found);
  const receives = (userId: string) => !deactivated.has(userId);
  const giving: Giving[] = [];
  for (const id of found) {
    const draft = published.get(id) as Draft;
    for (const [userId, fields] of givenBackTo(
      draft,
      makers.get(id),
      receives,
    )) {
      giving.push({ id, userId, action: draft.action, fields });
    }
  }
  const adders = giving.filter(({ action }) => action === "created");
  // A change recorded as no role, such as the seed's, is judged by every role its maker holds.
  const held = await readHeldRoles(
    transaction,
    adders
      .filter(({ id, userId }) => history.roleOf(id, userId) === null)
      .map(({ userId }) => userId),
  );
  const rolesOf = (id: string, userId: string) => {
    const roleId = history.roleOf(id, userId);
    return roleId === null ? (held.get(userId) ?? []) : [roleId];
  };
  const granted = await readGranted(transaction, [
    ...new Set(adders.flatMap(({ id, userId }) => rolesOf(id, userId))),
  ]);
  // An addition holding a value its adder's role doesn't see stays rejected where it stands, so
  // the value is neither shown to them nor lost when they submit it.
  const unseen = new Set(
    adders
      .filter(({ id, userId, fields }) => {
        const permissions = withImplied(
          rolesOf(id, userId).flatMap((roleId) => granted.get(roleId) ?? []),
        );
        const tierOf = history.tierOf(id);
        return Object.keys(fields).some(
          (field) => !seesClass(permissions, tierOf(field)),
        );
      })
      .map(({ id }) => id),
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
  const byMaker = new Map<string, Giving[]>();
  for (const one of going) {
    byMaker.set(one.userId, [...(byMaker.get(one.userId) ?? []), one]);
  }
  for (const [userId, given] of byMaker) {
    const made: Change[] = [];
    for (const { id, action, fields } of given) {
      const live = liveOf(id);
      const kept = before.get(`${id} ${userId}`);
      await keepUnpublished(
        transaction,
        userId,
        recordType,
        id,
        withGivenBack(action, fields, kept),
        live,
      );
      made.push(
        ...givenBackChanges(
          recordType,
          id,
          { action, fields },
          live,
          history.tierOf(id),
        ),
      );
    }
    // One change set for each maker, as the role they last changed the first record as.
    const [first] = given as [Giving];
    await recordChangesAs(
      transaction,
      { userId, roleId: history.roleOf(first.id, userId) },
      asDraft(made),
      "given-back",
      true,
    );
  }
  const goingByKey = new Map(
    going.map((one) => [`${one.id} ${one.userId}`, one]),
  );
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
      const given = goingByKey.get(`${row.recordId} ${row.userId}`);
      if (given === undefined) continue;
      await transaction
        .update(privateChanges)
        .set({
          reason,
          startedFrom: rebased(row.startedFrom, given.fields, liveOf(given.id)),
        })
        .where(
          and(
            eq(privateChanges.recordType, recordType),
            eq(privateChanges.recordId, row.recordId),
            eq(privateChanges.userId, row.userId),
          ),
        );
    }
  }
  const goneIds = new Set(goingIds);
  await setRejection(
    transaction,
    recordType,
    ids.filter((id) => !goneIds.has(id)),
    { state: "rejected", reason },
  );
}
