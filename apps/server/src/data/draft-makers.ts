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
  draftsNeedingAnother,
  endsDraft,
  inCountedOrder,
  standingChanges,
  type DraftKind,
  draftKey,
  draftKeyParts,
  seesEmployment,
  type Tier,
  withImplied,
  withoutUndoneDecisions,
} from "@fathom/shared";
import { and, eq, inArray, not, or, type SQL, sql } from "drizzle-orm";
import { type Actor, storedTier } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import { kindsWhere, listedKinds, makerKinds } from "./change-set-kinds.ts";
import { linkedPeopleOf } from "./column-types.ts";
import {
  type Draft,
  touchedIn,
  type Recorded,
  takesBack,
} from "./draft-records.ts";
import { changesOnlyHidden, linkingTableOf } from "./linked-people.ts";
import { hiddenReader } from "./listed-people.ts";
import { teamFieldsTold } from "./feature-team-told.ts";
import { closedByGone, replacedAtSubmit } from "./gone-sets.ts";
import {
  madeInOrder,
  notGivenUp,
  publishedInOrder,
  timesOf,
  undidMadeAtMicros,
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
  // The same, by user, null for Fathom itself, so a rejection gives each their own fields back.
  fieldEditorIds: Map<string, string | null>;
  // Everyone who changed the draft, by user, first to last.
  editorIds: (string | null)[];
  // Who began the draft, such as whoever drafted adding its record, null for Fathom itself.
  firstEditorId: string | null;
  // Whether the viewer changed the draft since it was last approved or discarded, and their role
  // does not let them approve their own, so another approver must approve it.
  needsOtherApprover: boolean;
  // Whether the viewer changed the draft since it was last approved or discarded.
  changedByUser: boolean;
  // For a record the viewer changed privately, who last changed each field of the published draft
  // their change stands over, as everyone else sees it.
  sharedFieldEditors?: Map<string, string | null>;
  // Who last changed that published draft, with the role they acted as and when.
  published?: Pick<Maker, "madeBy" | "madeAs" | "madeAt">;
}

// For readers who see every field of a draft, such as those of lists and columns, which are
// General.
export const everything = () => true;

const publishedNext = kindsWhere((rules) => rules.publishedNext);
const endingOpen = listedKinds(({ endsOpen }) => endsOpen);
const resetting = kindsWhere(({ resetsMakers }) => resetsMakers);

// The change sets holding a user's unpublished changes since they last discarded them all, of which
// publishing publishes those still held; those before are discarded, so are never published, and so is one that
// changed a record gone, whose changes to it were withdrawn with it. Fields given up on publishing,
// and changes withdrawn because their record went, stay in their maker's own history, never
// published and never counted as changing a draft; withdrawing those closes no other set.
export function openChangeSets(userId: string): SQL {
  return and(
    eq(changeSets.private, true),
    eq(changeSets.madeBy, userId),
    inArray(changeSets.kind, publishedNext),
    sql`${changeSets.madeAt} > coalesce((SELECT max(withdrawn.made_at) FROM fathom.change_sets AS withdrawn WHERE withdrawn.made_by = ${userId} AND withdrawn.kind IN (${endingOpen})), '-infinity')`,
    not(closedByGone),
    not(replacedAtSubmit),
  ) as SQL;
}

// Whether a user's private change to a record, read in an open change set, is still part of what they
// would submit: their private change to the record began no later. One they took back stays in its
// change set, which is then never published.
export const stillHeld = (userId: string): SQL<boolean> =>
  sql<boolean>`EXISTS (SELECT 1 FROM fathom.private_changes AS holding WHERE holding.user_id = ${userId} AND holding.record_type = ${changes.recordType} AND holding.record_id = ${changes.recordId} AND holding.since <= ${changeSets.madeAt})`;

// A user's private changes to drafts still to submit. None was made before the earliest they hold,
// which leaves out change sets taken back long ago without judging each.
export const stillToSubmit = (userId: string): SQL =>
  and(
    openChangeSets(userId),
    eq(changes.draft, true),
    sql`${changeSets.madeAt} >= (SELECT min(holding.since) FROM fathom.private_changes AS holding WHERE holding.user_id = ${userId})`,
    stillHeld(userId),
  ) as SQL;

// A change to a draft, or a decision on it, as draftMakers reads it for a viewer.
export interface MakerRow {
  id: number;
  takesBack: number | null;
  recordType: string;
  recordId: string;
  field: string;
  tier: string;
  draft: boolean;
  kind: string;
  keepsDraft: boolean;
  unpublished: boolean;
  // Whether it is in one of the viewer's open change sets, and not taken back.
  open: boolean;
  madeBy: string | null;
  madeAs: string | null;
  makerId: string | null;
  madeAt: Date;
  madeAtMicros: number;
  publishedAtMicros: number | null;
  undidMadeAtMicros: number | null;
  changeSetId: string;
  // For an undo, the change set it undid.
  undoes: string | null;
}

// Who changed each record's draft, from the rows of its history read for a viewer, as draftMakers
// sets out, given the records the viewer's own unpublished drafts change.
export function makersOf(
  rows: readonly MakerRow[],
  own: ReadonlySet<string>,
  viewer: { userId: string; approvesOwn: boolean },
  seen: (field: string, tier: Tier, recordId: string) => boolean,
  // The changes the viewer is told nothing of, such as one linking only people they don't see.
  untold: ReadonlySet<number> = new Set(),
): Map<string, Maker> {
  const makers = new Map<string, Maker>();
  // Private changes are read only to pair the changes given up with them. Unpublished changes
  // count only for the viewer's own unpublished drafts, which hold them.
  const marked = inCountedOrder(
    withoutUndoneDecisions(rows, makerKinds, (row) => !row.unpublished),
    makerKinds,
  ).map((row) => ({
    ...row,
    counts: !row.unpublished || (row.open && own.has(row.recordId)),
  }));
  // The viewer's changes count whatever their tier, since they made them.
  const mine = draftsChangedBy(marked, viewer.userId, makerKinds);
  const another = draftsNeedingAnother(marked, viewer.userId, makerKinds);
  const made = standingChanges(
    marked.map((row) => ({
      ...row,
      // A decision starts the draft's history again even when it names no field the reader sees.
      counts:
        row.counts &&
        (endsDraft(row, makerKinds) ||
          (!untold.has(row.id) &&
            seen(row.field, storedTier(row.tier), row.recordId))),
    })),
    makerKinds,
  );
  for (const changesMade of made.values()) {
    for (const change of changesMade.filter(({ counts }) => counts)) {
      const maker = makers.get(change.recordId);
      makers.set(change.recordId, {
        madeBy: change.madeBy,
        madeAs: change.madeAs,
        madeAt: change.madeAt,
        editors: [
          ...(maker?.editors ?? []).filter(
            (editor) => editor !== change.madeBy,
          ),
          change.madeBy,
        ],
        fieldEditors: new Map(maker?.fieldEditors).set(
          change.field,
          change.madeBy,
        ),
        fieldEditorIds: new Map(maker?.fieldEditorIds).set(
          change.field,
          change.makerId,
        ),
        editorIds: [
          ...(maker?.editorIds ?? []).filter(
            (editor) => editor !== change.makerId,
          ),
          change.makerId,
        ],
        firstEditorId:
          maker === undefined ? change.makerId : maker.firstEditorId,
        needsOtherApprover: !viewer.approvesOwn && another.has(change.recordId),
        changedByUser: mine.has(change.recordId),
      });
    }
  }
  // The viewer's own discard still to publish leaves nothing of theirs standing, but it is their
  // change, shown over the draft it takes back, so it is theirs to discard. The latest names it.
  for (const row of [...marked].reverse()) {
    if (
      own.has(row.recordId) &&
      !makers.has(row.recordId) &&
      row.counts &&
      row.unpublished &&
      row.makerId === viewer.userId &&
      endsDraft(row, makerKinds)
    ) {
      makers.set(row.recordId, {
        madeBy: row.madeBy,
        madeAs: row.madeAs,
        madeAt: row.madeAt,
        editors: [row.madeBy],
        fieldEditors: new Map(),
        fieldEditorIds: new Map(),
        editorIds: [row.makerId],
        firstEditorId: row.makerId,
        needsOtherApprover: false,
        changedByUser: true,
      });
    }
  }
  return makers;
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
  editorsOf(maker?.fieldEditors, fields, keyOf);

// Who last changed each field given, from those who changed it, by the name the reader knows it by.
export const editorsOf = (
  editors: ReadonlyMap<string, string | null> | undefined,
  fields: readonly string[],
  keyOf: (field: string) => string,
): Record<string, string | null> =>
  Object.fromEntries(
    fields.map((field) => [keyOf(field), editors?.get(field) ?? null]),
  );

// The fields a read sends for the published draft a private change stands over, by the kind's own
// rule: those of the private change and of that draft, each judged by its own action, since the
// private change leaves out a field it sets back to live, whose waiting value would then go unseen.
export const sharedFieldsOf = (
  draft: Draft,
  fieldsIn: (judged: readonly Draft[]) => readonly string[],
): readonly string[] =>
  draft.shared === undefined ? [] : fieldsIn([draft, draft.shared]);

// The published draft a private one stands over, as a read sends it beside the private one: what it
// does, its state, the record's values as it makes them, who last changed each field in it, and,
// once rejected, why, where the reader may see it; and whether the private one takes it back.
export function sharedVersion<Values>(
  draft: Draft,
  {
    before,
    fieldsIn,
    valuesOf,
    keyOf = (field) => field,
    editorsIn = (fields) => (editors) => editorsOf(editors, fields, keyOf),
    maker,
    reasonShown = () => true,
  }: {
    before: Recorded | undefined;
    // The fields the drafts given change, by the kind's own rule, as stored.
    fieldsIn: (judged: readonly Draft[]) => readonly string[];
    valuesOf: (fields: readonly string[]) => (version: Recorded) => Values;
    // A field's key, as the reader names it.
    keyOf?: (field: string) => string;
    editorsIn?: (
      fields: readonly string[],
    ) => (
      editors: ReadonlyMap<string, string | null> | undefined,
    ) => Record<string, string | null>;
    maker: Maker | undefined;
    reasonShown?: (judged: Draft) => boolean;
  },
): {
  shared?: {
    action: Draft["action"];
    state: Draft["state"];
    fields: Values;
    changed: string[];
    changedBy: Record<string, string | null>;
    reason?: string;
  };
  takesBack?: true;
} {
  const { shared } = draft;
  if (shared === undefined) return {};
  const fields = sharedFieldsOf(draft, fieldsIn);
  return {
    shared: {
      action: shared.action,
      state: shared.state,
      fields: valuesOf(fields)({ ...before, ...shared.fields }),
      changed: fields.map(keyOf),
      changedBy: editorsIn(fields)(maker?.sharedFieldEditors),
      ...(shared.state === "rejected" &&
      shared.reason !== null &&
      reasonShown(shared)
        ? { reason: shared.reason }
        : {}),
    },
    ...(takesBack(draft) ? { takesBack: true as const } : {}),
  };
}

// Who last changed a draft, with the role they acted as and when, as every read of one names them.
export const madeOf = (
  maker: Pick<Maker, "madeBy" | "madeAs" | "madeAt"> | undefined,
) => ({
  madeBy: maker?.madeBy ?? null,
  madeAs: maker?.madeAs ?? null,
  madeAt: maker?.madeAt.toISOString() ?? null,
});

// What every read of a draft sends after what the draft changes, in one order for every kind. A read
// whose reader may not see a whole draft says so with reasonShown, asked of the rejected draft whose
// reason it is, as sharedVersion asks it of the published draft beneath.
export function draftStanding<
  Judged extends Pick<Draft, "state" | "reason" | "unpublished">,
>(
  draft: Judged,
  maker: Maker | undefined,
  {
    reasonShown = () => true,
    marks = ownMarks(maker),
  }: {
    reasonShown?: (judged: Judged) => boolean;
    marks?: ReturnType<typeof viewerMarks>;
  } = {},
) {
  return {
    state: draft.state,
    ...(draft.state === "rejected" &&
    draft.reason !== null &&
    reasonShown(draft)
      ? { reason: draft.reason }
      : {}),
    ...(draft.unpublished === true ? { unpublished: true as const } : {}),
    ...madeOf(maker),
    editors: maker?.editors ?? [],
    ...marks,
  };
}

// A draft of a configuration record, such as a list, a choice or a column, as a read sends it: the
// fields it changes, in the record's own order, with their live values, and the published draft
// a private change stands over, so a discard can say it takes that away too.
export function fieldsDraftOut<Live extends Record<string, unknown>>(
  fieldNames: readonly string[],
  live: Recorded | undefined,
  draft: Draft,
  maker: Maker | undefined,
) {
  const changedIn = (judged: readonly Draft[]) => {
    const touched = touchedIn(live, judged);
    return fieldNames.filter((field) => touched.includes(field));
  };
  const valuesOf = (fields: readonly string[]) => (version: Recorded) =>
    Object.fromEntries(
      // The fields are the record's own, named just above.
      // eslint-disable-next-line security/detect-object-injection
      fields.map((field) => [field, version[field]]),
    ) as Partial<Live>;
  const changed = changedIn([draft]);
  return {
    action: draft.action,
    changed,
    live: live === undefined ? {} : valuesOf(changed)(live),
    ...sharedVersion(draft, {
      before: live,
      fieldsIn: changedIn,
      valuesOf,
      maker,
    }),
    ...draftStanding(draft, maker),
    changedBy: fieldEditorsOf(maker, changed),
  };
}

// The changes to the drafts given that link, or no longer link, only people the viewer doesn't see. A
// viewer who sees everyone, and a kind that links to nobody, cost nothing to read.
async function changesLinkingUnseen(
  reader: Pick<Database, "select">,
  viewer: Actor,
  recordType: DraftKind,
  ids: readonly string[],
): Promise<Set<number>> {
  const table = linkingTableOf(recordType);
  if (table === undefined || seesEmployment(viewer)) return new Set();
  const linking = await reader
    .select({
      id: changes.id,
      oldValue: changes.oldValue,
      newValue: changes.newValue,
    })
    .from(changes)
    .where(
      and(
        eq(changes.recordType, recordType),
        inArray(changes.recordId, [...ids]),
        eq(changes.draft, true),
        sql`(${changes.oldValue} -> 'people' IS NOT NULL OR ${changes.newValue} -> 'people' IS NOT NULL)`,
      ),
    );
  const hidden = await hiddenReader(reader, viewer, table).among(
    linking.flatMap(({ oldValue, newValue }) =>
      [oldValue, newValue].flatMap(linkedPeopleOf),
    ),
  );
  return new Set(
    linking.flatMap(({ id, oldValue, newValue }) =>
      changesOnlyHidden(oldValue, newValue, hidden) ? [id] : [],
    ),
  );
}

// Which of a draft's changes a read of its makers sees, by field, tier and record.
export type MakerSight = (
  field: string,
  tier: Tier,
  recordId: string,
) => boolean;

// Whose changes a read of makers counts: those the viewer is told of, as every page shows them, or
// everyone's, for a rule that holds whatever the viewer is told.
export type MakersTold = "viewer" | "everyone";

// Who changed each record's draft, and when, from the changes to it the reader may see, so a hidden
// change reveals nothing: the latest, and everyone since the record's last draft was approved or
// discarded. Rejecting a draft, or sending it for approval again unchanged, does not change it.
// Unpublished changes count only for the viewer's own unpublished drafts, which hold them: those
// given, such as none for the published drafts as everyone else sees them, or else the viewer's.
export async function draftMakers(
  reader: Pick<Database, "select">,
  recordType: DraftKind,
  ids: readonly string[],
  seen: MakerSight,
  viewer: Actor,
  ownRecords?: ReadonlySet<string>,
  toldOf: MakersTold = "viewer",
): Promise<Map<string, Maker>> {
  const makers = new Map<string, Maker>();
  const approvesOwn = viewer.permissions.includes("drafts:approve-own");
  for (const chunk of inChunks([...ids])) {
    const own =
      ownRecords ??
      new Set(
        (
          await reader
            .select({ id: privateChanges.recordId })
            .from(privateChanges)
            .where(
              and(
                eq(privateChanges.recordType, recordType),
                eq(privateChanges.userId, viewer.user.id),
                inArray(privateChanges.recordId, chunk),
              ),
            )
        ).map(({ id }) => id),
      );
    const rows = await reader
      .select({
        id: changes.id,
        takesBack: changes.takesBack,
        recordType: changes.recordType,
        recordId: changes.recordId,
        field: changes.field,
        tier: changes.tier,
        draft: changes.draft,
        kind: changeSets.kind,
        keepsDraft: changes.keepsDraft,
        unpublished: changeSets.private,
        // Only a private set can be open, so a published one reads nothing more.
        open: sql<boolean>`CASE WHEN ${changeSets.private} THEN (${openChangeSets(viewer.user.id)} AND ${stillHeld(viewer.user.id)}) ELSE false END`,
        madeBy: users.name,
        madeAs: roles.name,
        makerId: changeSets.madeBy,
        // When others could first see it, as the order counts it.
        madeAt: whenPublished,
        ...timesOf,
        undidMadeAtMicros,
        changeSetId: changes.changeSetId,
        undoes: changeSets.undoes,
      })
      .from(changes)
      .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
      .leftJoin(users, eq(users.id, changeSets.madeBy))
      .leftJoin(roles, eq(roles.id, changeSets.madeAsRoleId))
      .where(
        and(
          eq(changes.recordType, recordType),
          inArray(changes.recordId, chunk),
          or(eq(changes.draft, true), inArray(changeSets.kind, resetting)),
        ),
      )
      .orderBy(...madeInOrder);
    const told =
      recordType === "feature-team" && toldOf === "viewer"
        ? await teamFieldsTold(reader, viewer, chunk)
        : new Map<number, string | null>();
    const toldRows = rows.map((row) => {
      const field = told.get(row.id);
      return typeof field === "string"
        ? { ...row, field, tier: "general" as const }
        : row;
    });
    const untold = new Set([
      ...(toldOf === "viewer"
        ? await changesLinkingUnseen(reader, viewer, recordType, chunk)
        : []),
      // The viewer's own changes are never kept from them, so they can discard their draft.
      ...rows
        .filter(
          ({ id, makerId }) =>
            told.get(id) === null && makerId !== viewer.user.id,
        )
        .map(({ id }) => id),
    ]);
    const whose = { userId: viewer.user.id, approvesOwn };
    // The records the viewer changed privately, as everyone else sees them.
    const shared = makersOf(
      toldRows.filter(({ recordId }) => own.has(recordId)),
      new Set(),
      whose,
      seen,
      untold,
    );
    for (const [recordId, maker] of makersOf(
      toldRows,
      own,
      whose,
      seen,
      untold,
    )) {
      const sharedMaker = shared.get(recordId);
      makers.set(
        recordId,
        sharedMaker === undefined
          ? maker
          : {
              ...maker,
              sharedFieldEditors: sharedMaker.fieldEditors,
              published: sharedMaker,
            },
      );
    }
  }
  return makers;
}

// Who changed the published drafts of the records given, by draft key, read once for each kind with
// the sight each kind gives.
export async function publishedMakers(
  reader: Pick<Database, "select">,
  viewer: Actor,
  records: readonly { recordType: DraftKind; recordId: string }[],
  sightOf: (kind: DraftKind) => MakerSight,
  toldOf: MakersTold = "viewer",
): Promise<Map<string, Maker>> {
  const byKind = new Map<DraftKind, Set<string>>();
  for (const { recordType, recordId } of records) {
    byKind.set(recordType, (byKind.get(recordType) ?? new Set()).add(recordId));
  }
  const found = new Map<string, Maker>();
  for (const [kind, ids] of byKind) {
    const makers = await draftMakers(
      reader,
      kind,
      [...ids],
      sightOf(kind),
      viewer,
      new Set(),
      toldOf,
    );
    for (const [id, maker] of makers) found.set(draftKey(kind, id), maker);
  }
  return found;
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
          id: changes.id,
          takesBack: changes.takesBack,
          recordType: changes.recordType,
          recordId: changes.recordId,
          field: changes.field,
          draft: changes.draft,
          kind: changeSets.kind,
          keepsDraft: changes.keepsDraft,
          makerId: changeSets.madeBy,
          ...timesOf,
          undidMadeAtMicros,
          changeSetId: changes.changeSetId,
          undoes: changeSets.undoes,
          counts: sql<boolean>`NOT ${changeSets.private}`,
        })
        .from(changes)
        .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
        .where(
          and(
            eq(changes.recordType, recordType),
            inArray(changes.recordId, chunk),
            // Everyone's changes, so each change given up pairs with what it gives up.
            or(eq(changes.draft, true), inArray(changeSets.kind, resetting)),
          ),
        );
      const standing = withoutUndoneDecisions(
        rows,
        makerKinds,
        ({ counts }) => counts,
      );
      if (draftsNeedingAnother(standing, actor.user.id, makerKinds).size > 0) {
        throw new ForbiddenError(
          "This account changed a draft here, so another approver must approve it.",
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
  const makers = await draftMakers(reader, recordType, [id], everything, actor);
  return makers.get(id)?.changedByUser === true;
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
          // Changes nobody else sees yet are no part of the draft decided, nor those given up on
          // publishing, which are as if never made.
          eq(changeSets.private, false),
          notGivenUp,
        ),
      )
      .orderBy(...publishedInOrder);
    for (const { recordId, roleId } of rows) roleOf.set(recordId, roleId);
  }
  const granted = await readGranted(reader, [...roleOf.values()]);
  return new Map(
    [...roleOf].map(([recordId, roleId]) => [
      recordId,
      // Every role asked for is read.
      { permissions: withImplied(granted.get(roleId) as string[]) },
    ]),
  );
}

// The permissions each role given grants, read once for them all. A change recorded with no role,
// such as the seed's, grants none.
export async function readGranted(
  reader: Pick<Database, "select">,
  roleIds: readonly (string | null)[],
): Promise<Map<string | null, string[]>> {
  const granted = new Map<string | null, string[]>(
    [...new Set(roleIds)].map((id) => [id, []]),
  );
  const asked = [...granted.keys()].filter((id): id is string => id !== null);
  for (const chunk of inChunks(asked)) {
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
  return granted;
}
