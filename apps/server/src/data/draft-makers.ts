// SPDX-License-Identifier: Apache-2.0

// Who made each draft, and the refusal of an approval of drafts the approver changed. Part of the
// data access layer.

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
  endsChanges,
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
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { type Actor, storedTier } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import { kindsWhere, makerKinds } from "./change-set-kinds.ts";
import { linkedPeopleOf } from "./column-types.ts";
import { changesOnlyHidden, linkingTableOf } from "./linked-people.ts";
import { hiddenReader } from "./listed-people.ts";
import { teamFieldsTold } from "./feature-team-told.ts";
import { openChangeSets, stillHeld } from "./open-sets.ts";
import { valueGoingWith } from "./dated-fields.ts";
import { togetherIn } from "./together.ts";
import {
  changesShared,
  endsField,
  madeInOrder,
  notGivenUp,
  publishedInOrder,
  timesOf,
  undidMadeAtMicros,
  whenPublished,
} from "./history-order.ts";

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
  // Whether the viewer submitted a change to the draft since it was last approved or discarded, and
  // their role does not let them approve their own, so another approver must approve it. Their
  // private change over it is no part of what an approval approves.
  needsOtherApprover: boolean;
  // Whether the viewer changed the draft since it was last approved or discarded.
  changedByUser: boolean;
  // For a record the viewer changed privately, who last changed each field of the published draft
  // their change stands over, as everyone else sees it.
  sharedFieldEditors?: Map<string, string | null>;
  // Who last changed that published draft, with the role they acted as and when, everyone who
  // changed it, and whether the viewer submitted any of it.
  published?: Pick<
    Maker,
    "madeBy" | "madeAs" | "madeAt" | "editors" | "changedByUser"
  >;
}

// For readers who see every field of a draft, such as those of lists and columns, which are
// General.
export const everything = () => true;

const resetting = kindsWhere(({ resetsMakers }) => resetsMakers);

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

// The fields a change names its maker for: its own, and any others of the same choice already named,
// since a part left at the value another maker gave it records no change. A person's State and End go
// together too, but each has a class of its own, so whoever chose one may not see the other.
const partsNamed = (
  { recordType, field }: MakerRow,
  maker: Maker | undefined,
): string[] => [
  field,
  ...togetherIn(recordType)(field).filter(
    (part) =>
      maker?.fieldEditors.has(part) &&
      (recordType !== "person" ||
        valueGoingWith(part) === valueGoingWith(field)),
  ),
];

// Who changed each record's draft, from the rows of its history read for a viewer, as draftMakers
// sets out, given the records the viewer's own unpublished drafts change.
export function makersOf(
  rows: readonly MakerRow[],
  own: ReadonlySet<string>,
  viewer: { userId: string; approvesOwn: boolean },
  seen: MakerSight,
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
  // Judged as an approval is refused, by what was submitted alone.
  const another = draftsNeedingAnother(
    marked.map((row) => ({ ...row, counts: !row.unpublished })),
    viewer.userId,
    makerKinds,
  );
  const needsOtherApprover = (recordId: string) =>
    !viewer.approvesOwn && another.has(recordId);
  const made = standingChanges(
    marked.map((row) => ({
      ...row,
      // A decision starts the draft's history again even when it names no field the reader sees.
      counts:
        row.counts &&
        (endsChanges(row, makerKinds) ||
          (!untold.has(row.id) &&
            seen(
              row.field,
              storedTier(row.tier),
              row.recordId,
              row.makerId === viewer.userId,
            ))),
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
        fieldEditors: new Map([
          ...(maker?.fieldEditors ?? []),
          ...partsNamed(change, maker).map(
            (field) => [field, change.madeBy] as const,
          ),
        ]),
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
        needsOtherApprover: needsOtherApprover(change.recordId),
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
        needsOtherApprover: needsOtherApprover(row.recordId),
        changedByUser: true,
      });
    }
  }
  return makers;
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

// Which of a draft's changes a read of its makers sees, by field, tier, record and whether the viewer
// made it.
export type MakerSight = (
  field: string,
  tier: Tier,
  recordId: string,
  byViewer: boolean,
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
        endsField,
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
          changesShared,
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
          endsField,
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
            changesShared,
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
