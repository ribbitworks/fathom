// SPDX-License-Identifier: Apache-2.0

// Giving drafts back: a rejected draft goes back to its makers as their own private changes, and a
// draft one maker discards gives each other maker their part back; nobody else sees what went back.
// Part of the data access layer.

import { inChunks, privateChanges, userRoles, users } from "@fathom/db";
import { type DraftKind, type Tier } from "@fathom/shared";
import { and, eq, inArray, isNotNull, or } from "drizzle-orm";
import { type Actor, actorWith } from "../access.ts";
import {
  changesBetween,
  type Change,
  type StoredChange,
  type Transaction,
} from "./changes.ts";
import type { Untold } from "./discard-give-back.ts";
import {
  draftMakers,
  everything,
  type Maker,
  readGranted,
} from "./draft-makers.ts";
import {
  asDraft,
  type Draft,
  type Recorded,
  reasonWithheld,
} from "./draft-records.ts";
import {
  deleteDrafts,
  keepGivenBack,
  draftsForRules,
  setRejection,
} from "./drafts.ts";
import { columnTiersNow, draftsNotSeenWhole } from "./change-history.ts";
import { readDraftNow, type DraftNow } from "./draft-now.ts";
import { readColumnTables } from "./history-visibility.ts";
import { recordTakingBack } from "./private-withdrawals.ts";
import { type Together, togetherIn } from "./together.ts";

// Whose each value of a draft of the kind given is: each maker with the values they put in it, by
// the rule a rejection gives them back by.
export const valuesOf = (
  recordType: DraftKind,
  draft: Pick<Draft, "action" | "fields">,
  maker: GivenMaker | undefined,
  receives?: (userId: string) => boolean,
): Map<string, Recorded> =>
  givenBackTo(draft, maker, receives, togetherIn(recordType));

// Whose each value of a draft discarded by the account given goes back to: each other maker's part
// of a change, by the rule a rejection gives them back by, so a value of the discarder's that
// changes together with one another maker changed last goes to them too. The rest goes with the
// draft, and so does an addition, whose record goes for everyone, and a draft the discarder made no
// part of, which they discard for its makers, unless told that its parts go back all the same.
export const othersPartsOf =
  (discarderId: string, { evenWithNoPart = false } = {}): PartsOf =>
  (recordType, draft, maker, receives) =>
    draft.action === "created" ||
    !(evenWithNoPart || maker?.editorIds.includes(discarderId))
      ? new Map()
      : new Map(
          [...valuesOf(recordType, draft, maker, receives)].filter(
            ([userId]) => userId !== discarderId,
          ),
        );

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
  together: Together = (field) => [field],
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
  const chosen = [...ownerOf.keys()].map((field) =>
    together(field).filter((one) => ownerOf.has(one)),
  );
  for (const held of chosen) {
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
      // A value of theirs as it is live is held by no field, so what comes back never fills it in.
      ...Object.fromEntries(
        Object.entries(fields).filter(([field]) => !own.includes(field)),
      ),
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

export interface Giving {
  id: string;
  userId: string;
  action: Draft["action"];
  fields: Recorded;
}

const givingKey = ({ id, userId }: Pick<Giving, "id" | "userId">) =>
  `${userId} ${id}`;

// The changes that tell whether a maker sees a part going back to them, of those made to its draft:
// the last to each field, as a change from its live value, since that is all the part does. All of
// them where none was recorded for a field, such as one Fathom set, since nothing else tells how
// sensitive it is.
export function changesOfPart<
  Made extends Pick<StoredChange, "field" | "oldValue">,
>(
  { fields }: Pick<Draft, "fields">,
  made: readonly Made[],
  live: Recorded | undefined,
): Made[] {
  const last = new Map(made.map((change) => [change.field, change]));
  const liveValues = new Map(Object.entries(live ?? {}));
  const found = Object.keys(fields).map((field) => last.get(field));
  return found.includes(undefined)
    ? [...made]
    : found
        .filter((change) => change !== undefined)
        .map((change) => ({
          ...change,
          oldValue: liveValues.get(change.field) ?? null,
        }));
}

// Of the parts given, those whose maker doesn't see every change they are judged by, by the history's
// rules, as "user id": neither a value nor a reason that may repeat one goes to a maker who can't
// see it. Each maker is judged as the role they last changed the record as while they still hold
// it, or else, as with none recorded, such as the seed's, as every role they hold.
async function notSeenBy(
  transaction: Transaction,
  actor: Actor,
  recordType: DraftKind,
  giving: readonly Giving[],
  changesOf: (part: Giving) => StoredChange[],
  roleOf: DraftNow["roleOf"],
): Promise<Set<string>> {
  const held = await readHeldRoles(
    transaction,
    giving.map(({ userId }) => userId),
  );
  const rolesOf = ({ id, userId }: Giving) => {
    const roleId = roleOf(id, userId);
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
    { userId: string; roles: string[]; parts: Giving[] }
  >();
  for (const one of giving) {
    const roles = rolesOf(one);
    const key = `${one.userId} ${roles.join(" ")}`;
    const same = judged.get(key) ?? {
      userId: one.userId,
      roles,
      parts: [],
    };
    same.parts.push(one);
    judged.set(key, same);
  }
  const unseen = new Set<string>();
  const tierNow = columnTiersNow(transaction);
  for (const { userId, roles, parts } of judged.values()) {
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
      new Map(parts.map((part) => [part.id, changesOf(part)])),
      tables,
      tierNow,
    );
    for (const id of notSeen) unseen.add(givingKey({ id, userId }));
  }
  return unseen;
}

// Whose part of a draft goes back to whom, given the draft, its makers and who may have it back.
export type PartsOf = (
  recordType: DraftKind,
  draft: Pick<Draft, "action" | "fields">,
  maker: GivenMaker | undefined,
  receives: (userId: string) => boolean,
) => Map<string, Recorded>;

export interface PartsGoing {
  parts: Giving[];
  // Whether the maker of each part given sees all of its record's draft, or all of the part itself.
  seenBy: (
    parts: readonly Giving[],
    judged: "draft" | "part",
  ) => Promise<(part: Giving) => boolean>;
  draftNow: DraftNow;
}

// The parts of the published drafts of the records of one kind given that go back to their makers,
// by the rule given, to active accounts only. The published draft's makers only: the actor's own
// private changes are not part of it. Where the discarder isn't told of all of it, the fields left
// waiting go to nobody, as do the fields withheld.
export async function partsGoing(
  transaction: Transaction,
  actor: Actor,
  recordType: DraftKind,
  ids: readonly string[],
  liveOf: (id: string) => Recorded | undefined,
  partsOf: PartsOf,
  untold?: Untold,
  withheld: (id: string) => readonly string[] = () => [],
): Promise<PartsGoing> {
  const published = await draftsForRules(transaction, recordType, ids);
  const found = ids.filter((id) => published.has(id));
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
    const kept = new Set([...(untold?.staying ?? []), ...withheld(id)]);
    const going = Object.fromEntries(
      Object.entries(draft.fields).filter(([field]) => !kept.has(field)),
    );
    for (const [userId, fields] of partsOf(
      recordType,
      { ...draft, fields: going },
      makers.get(id),
      receives,
    )) {
      giving.push({ id, userId, action: draft.action, fields });
    }
  }
  return {
    parts: giving,
    seenBy: async (parts, judged) => {
      const unseen = await notSeenBy(
        transaction,
        actor,
        recordType,
        parts,
        (part) => {
          const made = draftNow.changesOf(part.id);
          return judged === "draft"
            ? made
            : changesOfPart(part, made, liveOf(part.id));
        },
        draftNow.roleOf,
      );
      return (part) => !unseen.has(givingKey(part));
    },
    draftNow,
  };
}

// Keeps each part given back as its maker's own private change, for its reason or none, with
// one change set for each maker and role, so each is submitted apart, as the role its maker last
// changed it as, with the access history taking the values back writes once for each.
export async function keepPartsGiven(
  transaction: Transaction,
  recordType: DraftKind,
  going: readonly Giving[],
  draftNow: DraftNow,
  liveOf: (id: string) => Recorded | undefined,
  reasonOf: (part: Giving) => string | null,
): Promise<void> {
  const goingIds = [...new Set(going.map(({ id }) => id))];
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
      before.set(givingKey({ id: row.recordId, userId: row.userId }), row);
    }
  }
  await keepGivenBack(
    transaction,
    recordType,
    going.map((part) => {
      const { id, userId, action, fields } = part;
      const kept = before.get(givingKey(part));
      return {
        userId,
        id,
        fields,
        draft: withGivenBack(action, fields, kept),
        kept,
        live: liveOf(id),
        reason: reasonOf(part),
      };
    }),
  );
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
}

// Rejects the published drafts of the records of one kind given for a reason: each goes back to its
// makers as their own private changes, rejected for it, and the published draft goes. A maker who
// doesn't see all of the draft isn't given the reason. A draft stays published, rejected, where no
// account that may have it back made it, or where a maker doesn't see all of their own part, or, for
// a removal, of the draft.
export async function rejectedIn(
  transaction: Transaction,
  actor: Actor,
  recordType: DraftKind,
  ids: readonly string[],
  reason: string,
  liveOf: (id: string) => Recorded | undefined,
): Promise<void> {
  const { parts, seenBy, draftNow } = await partsGoing(
    transaction,
    actor,
    recordType,
    ids,
    liveOf,
    valuesOf,
  );
  const seesWhole = await seenBy(parts, "draft");
  const inPart = parts.filter((part) => !seesWhole(part));
  const seesPart =
    inPart.length === 0 ? seesWhole : await seenBy(inPart, "part");
  // A removal holds no field to judge its maker's sight by.
  const staying = new Set(
    inPart
      .filter((part) => part.action === "deleted" || !seesPart(part))
      .map(({ id }) => id),
  );
  const going = parts.filter(({ id }) => !staying.has(id));
  const goingIds = [...new Set(going.map(({ id }) => id))];
  await deleteDrafts(transaction, recordType, goingIds);
  await keepPartsGiven(
    transaction,
    recordType,
    going,
    draftNow,
    liveOf,
    (part) => (seesWhole(part) ? reason : reasonWithheld),
  );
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
