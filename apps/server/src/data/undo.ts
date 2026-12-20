// SPDX-License-Identifier: Apache-2.0

// Undoing a change set: putting back the old values of everything it changed, recorded as a new
// change set. Part of the data access layer.

import {
  changes,
  changeSets,
  type Database,
  databaseCodes,
  hasDatabaseCode,
  listItems,
  lists,
  lockNamed,
  people,
  type Reader,
  savedViews,
  removePrivateLinks,
} from "@fathom/db";
import {
  type DraftKind,
  recordTypeSchema,
  seesClass,
  type Tier,
} from "@fathom/shared";
import { and, asc, eq, inArray, not, or, sql } from "drizzle-orm";
import { madeWithColumn } from "./new-lists.ts";
import { submittedAtOnce } from "./discard-at-once.ts";
import { undoneParts } from "./discard-parts.ts";
import { rulesOf } from "./change-set-kinds.ts";
import { undoMessageChange } from "./message-changes.ts";
import { partedFrom, publishedCopyId, seenSets } from "./gone-sets.ts";
import { madeAfter, publishedOver } from "./history-order.ts";
import { foldedInto } from "./open-sets.ts";
import { givingUpDiscards } from "./private-give-ups.ts";
import {
  type Actor,
  mostSensitive,
  requirePermission,
  requireSensitivityEdit,
  type Sensitivity,
  storedTier,
  tierOfSensitivity,
} from "../access.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import {
  type RecordType,
  recordChanges,
  type StoredChange,
  type Transaction,
} from "./changes.ts";
import { keepRejections, lockDrafts, setRejection } from "./drafts.ts";
import { rejectedField } from "./draft-records.ts";
import { columnAsSeenBy } from "./column-state.ts";
import { editsDraft } from "./draft-editors.ts";
import { lockFields } from "./fields.ts";
import { removeEmptyOrders } from "./lists.ts";
import { peopleFitColumns, recordSensitiveChanges } from "./person-fields.ts";
import { personTier } from "./person-tiers.ts";
import { requireViewUndo, type ViewNow, viewNow } from "./view-history.ts";
import { undoTeamDrafts } from "./feature-team-undo.ts";
import {
  changesPrivatePage,
  changesPrivateView,
  requirePrivateUndo,
  undoPrivateChanges,
} from "./private-undo.ts";
import { recordTeamDayChanges } from "./feature-team-days.ts";
import {
  hireSensitivities,
  readHireTier,
  recordHiringChanges,
} from "./hire-fields.ts";
import { undoHireDrafts } from "./hire-approvals.ts";
import {
  byKind,
  changedSince,
  givenBackSince,
  onlyMakerUndoes,
  recordsOf,
  remove,
  putBackLive,
  reversed,
  type Undone,
} from "./undo-records.ts";
import {
  undoColumnDrafts,
  undoListDrafts,
  undoPersonDrafts,
  undoSettingsDrafts,
} from "./undo-drafts.ts";

// The more sensitive of two tiers.
const higher = (first: Tier, second: Tier): Tier =>
  mostSensitive([first, second]);

// The identifiers of the records of one kind.
const idsOf = (records: readonly Undone[], kind: RecordType) =>
  records.filter((record) => record.recordType === kind).map(({ id }) => id);

// Kinds of the plan's records, whose changes are not undone yet. The planning settings are left
// out: they link to nothing, so putting back their draft breaks no rule across records.
const planRecordTypes: ReadonlySet<string> = new Set(
  recordTypeSchema.options.filter((type) => type !== "planning-settings"),
);

// A feature team's lead days are Personal, yet those who edit teams without Personal details may
// draft some of them, so undoing checks the days themselves, as drafting them does.
const isTeamDay = ({ recordType, field }: StoredChange) =>
  recordType === "feature-team" && field === "leadFrom";

// The permissions each kind of record needs to change it. Planned hires also need the hiring plan,
// checked with its class.
const editPermissions = {
  list: ["configuration:edit"],
  "list-item": ["configuration:edit"],
  "choice-order": ["configuration:edit"],
  // Editing them is checked for each column's table.
  field: [],
  person: ["people:edit"],
  "planned-hire": ["people:edit"],
  // Editing them is checked for the teams themselves.
  "feature-team": ["feature-teams:view"],
  // Who may change each view, by opening its table's page, is checked for the view itself.
  "saved-view": [],
  "planning-settings": ["configuration:edit"],
} as const;

// Whether a change set adds or discards a column only drafted to be added, as Features' and
// Activities' column dialogs do with a new list.
const addsOrDiscardsColumn = (records: readonly Undone[]): boolean =>
  records.some(
    ({ recordType, action, draft }) =>
      recordType === "field" &&
      draft &&
      (action === "created" || action === "deleted"),
  );

// A new list drafted with a column, and its choices, go with the column: their drafts, added or
// discarded in a change set that adds or discards a column, are undone by whoever may undo the
// column, checked with it. Only a list New list made with a column, as its draft recorded, counts.
async function goesWithColumn(
  reader: Reader,
  records: readonly Undone[],
  record: Undone,
): Promise<boolean> {
  return (
    record.draft &&
    (record.recordType === "list" || record.recordType === "list-item") &&
    (record.action === "created" || record.action === "deleted") &&
    addsOrDiscardsColumn(records) &&
    (await madeWithColumn(reader, record.recordType, record.id))
  );
}

// Lists and columns change class live only when moved, which needs Classify data now, so a move is
// moved back rather than undone.
const isClassMove = ({ recordType, draft, action, old }: Undone): boolean =>
  (recordType === "list" || recordType === "field") &&
  !draft &&
  action === "changed" &&
  old.has("visibility");

// Locks every live record the undo changes that still exists, in the order other changes lock
// them: lists, then their choices, then columns, then people, then saved views. Records it changes
// only in their drafts, such as hires, feature teams and the planning settings, need only the
// drafts' lock. A change saved at the same moment either finishes first, and is then seen as a
// change since, or waits for the undo.
async function lockRecords(
  transaction: Transaction,
  records: readonly Undone[],
): Promise<void> {
  const choiceIds = idsOf(records, "list-item");
  const choiceLists = await transaction
    .select({ listId: listItems.listId })
    .from(listItems)
    .where(inArray(listItems.id, choiceIds));
  const listIds = [
    ...idsOf(records, "list"),
    ...choiceLists.map(({ listId }) => listId),
    // A deleted choice's list, which the undo puts it back in.
    ...records.flatMap((record) => {
      const listId = record.old.get("listId");
      return record.recordType === "list-item" && typeof listId === "string"
        ? [listId]
        : [];
    }),
  ];
  await transaction
    .select({ id: lists.id })
    .from(lists)
    .where(inArray(lists.id, [...new Set(listIds)]))
    .orderBy(asc(lists.id))
    .for("update");
  await transaction
    .select({ id: listItems.id })
    .from(listItems)
    .where(inArray(listItems.id, choiceIds))
    .orderBy(asc(listItems.id))
    .for("update");
  await lockFields(transaction);
  await transaction
    .select({ id: people.id })
    .from(people)
    .where(inArray(people.id, idsOf(records, "person")))
    .orderBy(asc(people.id))
    .for("update");
  await transaction
    .select({ id: savedViews.id })
    .from(savedViews)
    .where(inArray(savedViews.id, idsOf(records, "saved-view")))
    .orderBy(asc(savedViews.id))
    .for("update");
}

// Refuses undoing a change set once a record it changed has changed since, other than by the part
// of the same undo already made, if any, and what submitting that part did. Only changes the user
// may see count: another user's unpublished changes stay theirs, and a record they hold refuses the
// undo for that reason instead. A step of the user's own that the change set records again as one
// with the rest of its run changed nothing else, so doesn't count. Where the undo puts a discarded
// draft back for everyone, a part of it given back to another maker counts too, as the draft would
// otherwise be both waiting again and theirs.
async function refuseChangedSince(
  transaction: Transaction,
  actor: Actor,
  changeSetId: string,
  rows: readonly StoredChange[],
  partMade: string | null,
  putsDraftBack: boolean,
): Promise<void> {
  const later = await transaction
    .select({ kind: changeSets.kind, madeBy: changeSets.madeBy })
    .from(changes)
    .innerJoin(changeSets, eq(changeSets.id, changes.changeSetId))
    .where(
      and(
        or(
          madeAfter(changeSetId, Math.max(...rows.map(({ id }) => id))),
          publishedOver(changeSetId),
        ),
        or(
          seenSets(actor),
          putsDraftBack ? eq(changeSets.kind, "given-back") : undefined,
        ),
        not(partedFrom(changeSetId)),
        not(foldedInto(changeSetId, actor.user.id)),
        partMade === null
          ? undefined
          : sql`NOT (${changeSets.madeBy} IS NOT DISTINCT FROM ${actor.user.id} AND ${changeSets.madeAt} >= (SELECT made_at FROM fathom.change_sets WHERE id = ${partMade}))`,
        or(
          ...recordsOf(rows).map((record) =>
            and(
              eq(changes.recordType, record.recordType),
              eq(changes.recordId, record.id),
            ),
          ),
        ),
      ),
    )
    // Parts given back last, so any other change since is the reason given.
    .orderBy(sql`${changeSets.kind} = 'given-back'`)
    .limit(1);
  const [one] = later;
  if (one === undefined) return;
  throw new ConflictError(
    one.kind === "given-back" && one.madeBy !== actor.user.id
      ? givenBackSince
      : changedSince,
  );
}

async function undoIn(
  transaction: Transaction,
  actor: Actor,
  changeSetId: string,
  part?: { of: keyof ReturnType<typeof undoneParts>; after: string | null },
): Promise<string | null> {
  // Unpublished changes are seen only by their maker, so for anyone else they are not there.
  const [changeSet] = await transaction
    .select({
      kind: changeSets.kind,
      madeBy: changeSets.madeBy,
      madeAt: changeSets.madeAt,
      private: changeSets.private,
    })
    .from(changeSets)
    .where(and(eq(changeSets.id, changeSetId), seenSets(actor)));
  if (changeSet === undefined) throw new NotFoundError();
  const privatePage = await changesPrivatePage(transaction, changeSetId);
  if (privatePage || (await changesPrivateView(transaction, changeSetId))) {
    requirePrivateUndo(actor, changeSet.madeBy);
  }
  if (changeSet.madeBy !== actor.user.id) {
    throw new ForbiddenError(onlyMakerUndoes);
  }
  const refused = rulesOf(changeSet.kind).undoRefused;
  if (refused !== null) throw new ConflictError(refused);
  // Undoing the same change twice at once: the second waits, then finds the first's changes since.
  await lockNamed(transaction, `change-sets:${changeSetId}`);
  const all = await transaction
    .select()
    .from(changes)
    .where(eq(changes.changeSetId, changeSetId))
    .orderBy(asc(changes.id));
  const rows = part === undefined ? all : undoneParts(all)[part.of];
  if (rows.length === 0) return null;
  const records = recordsOf(rows);
  if (records.some(isClassMove)) {
    throw new ConflictError(
      "A change of class can't be undone; change it back instead.",
    );
  }
  if (privatePage) {
    return undoPrivateChanges(transaction, actor, rows);
  }
  if (records.some(({ recordType }) => planRecordTypes.has(recordType))) {
    throw new ConflictError(
      "Changes to the plan and allocations can't be undone yet; change or discard the draft instead.",
    );
  }
  // Before the planning settings were drafted, their changes were saved live, with nothing to put
  // back but the live row.
  if (
    records.some(
      ({ recordType, draft }) => recordType === "planning-settings" && !draft,
    )
  ) {
    throw new ConflictError(
      "This change to the planning settings can't be undone; change them instead.",
    );
  }
  for (const record of records) {
    if (await goesWithColumn(transaction, records, record)) continue;
    for (const permission of editPermissions[
      record.recordType as keyof typeof editPermissions
    ]) {
      requirePermission(actor, permission);
    }
    if (record.recordType === "field") {
      // A column's removal records the table it was on; otherwise it is still there to read.
      const recorded = record.old.get("tableName");
      const column =
        typeof recorded === "string"
          ? { tableName: recorded }
          : await columnAsSeenBy(transaction, actor.user.id, record.id);
      if (column === undefined) throw new ConflictError(changedSince);
      if (!editsDraft(actor, "field", column)) throw new ForbiddenError();
    }
  }
  if (records.some(({ recordType }) => recordType === "planned-hire")) {
    requireSensitivityEdit(actor, "hiring-plan");
  }
  const draftRecords = records.filter(({ draft }) => draft);
  const liveRecords = records.filter(({ draft }) => !draft);
  // Drafts are locked before any row, as every change to them does, so an undo that changes a
  // draft, or removes a choice or column one could be given, waits for them.
  await lockDrafts(transaction);
  await lockRecords(transaction, records);
  // A person's details are as sensitive as they are now, such as a position or a column's values
  // as their list, or were when they changed, whichever is more sensitive, as are a hire's, whose
  // own details need Edit Hiring plan instead.
  const tierNow = personTier(
    await columnsWithAdded(transaction, undefined),
    [],
  );
  const hireTierNow = await readHireTier(transaction);
  // So is a saved view's history, as sensitive as the columns it uses are now.
  const views = new Map<string, ViewNow>();
  for (const record of records) {
    if (record.recordType === "saved-view") {
      const held = rows
        .filter(
          (row) => row.recordId === record.id && row.field === "definition",
        )
        .flatMap((row) => [row.oldValue, row.newValue]);
      views.set(record.id, await viewNow(transaction, actor, record.id, held));
    }
  }
  const undoing = reversed(rows).map((change) => {
    if (change.recordType === "person") {
      return { ...change, tier: higher(change.tier, tierNow(change.field)) };
    }
    if (change.recordType === "planned-hire") {
      return {
        ...change,
        tier: higher(change.tier, hireTierNow(change.field)),
      };
    }
    return change.recordType === "saved-view"
      ? {
          ...change,
          // Every view the change set changed has its tier, found just above.
          tier: higher(
            change.tier,
            (views.get(change.recordId) as ViewNow).tier,
          ),
        }
      : change;
  });
  // Each tier is its own permission, so the actor needs every tier a change had and has now, not
  // only the most sensitive. A view's tier is that of the columns it uses, and a column's that of its
  // values, which, as when drafting them, are needed only to be seen.
  const tiersOf = (change: StoredChange): Sensitivity[] => {
    const recorded = storedTier(change.tier);
    if (change.recordType === "person") {
      return [recorded, tierNow(change.field)];
    }
    if (change.recordType === "planned-hire") {
      return hireSensitivities(change.field, [
        recorded,
        hireTierNow(change.field),
      ]);
    }
    if (change.recordType === "saved-view") {
      return [recorded, (views.get(change.recordId) as ViewNow).tier];
    }
    return [recorded];
  };
  for (const change of rows) {
    for (const tier of new Set(tiersOf(change))) {
      if (change.recordType === "saved-view" || change.recordType === "field") {
        if (
          !seesClass(
            actor.permissions,
            tierOfSensitivity(actor.dataClasses)(tier),
          )
        ) {
          throw new ForbiddenError();
        }
      } else if (tier !== "general" && !isTeamDay(change)) {
        requireSensitivityEdit(actor, tier);
      }
    }
  }
  for (const record of records) {
    if (record.recordType === "saved-view") {
      await requireViewUndo(
        transaction,
        actor,
        record.id,
        // Every view the change set changed has its table, found above.
        (views.get(record.id) as ViewNow).table,
        record.old,
      );
    }
  }
  await refuseChangedSince(
    transaction,
    actor,
    changeSetId,
    all,
    part?.after ?? null,
    rulesOf(changeSet.kind).resetsMakers && !changeSet.private,
  );
  // Undoing a private removal takes its discards back the way discarding it by choice does.
  if (rulesOf(changeSet.kind).resetsMakers) {
    await givingUpDiscards(transaction, actor, rows, changeSetId);
  }
  // Sending rejected drafts again changed the published drafts' state alone, so undoing it rejects
  // them again.
  if (rulesOf(changeSet.kind).undoneBy === "rejectingAgain") {
    for (const record of draftRecords) {
      await setRejection(
        transaction,
        record.recordType as DraftKind,
        [record.id],
        {
          state: "rejected",
          reason: String(record.old.get(rejectedField)),
        },
      );
    }
    await recordSensitiveChanges(transaction, actor.user.id, undoing);
    await recordHiringChanges(transaction, actor.user.id, undoing);
    return recordChanges(transaction, actor, undoing, "edit", false);
  }

  const ascending = [...liveRecords].sort((a, b) => byKind(a) - byKind(b));
  await putBackLive(transaction, actor, ascending);
  const created = ascending.filter(({ action }) => action === "created");
  // People added together, such as pasted rows, are removed in one statement.
  const addedPeople = idsOf(created, "person");
  await removePrivateLinks(transaction, "people", addedPeople);
  await transaction.delete(people).where(inArray(people.id, addedPeople));
  for (const record of created
    .filter((record) => record.recordType !== "person")
    .reverse()) {
    await remove(transaction, record);
  }
  const personDrafts = draftRecords.filter(
    ({ recordType }) => recordType === "person",
  );
  const hireDrafts = draftRecords.filter(
    ({ recordType }) => recordType === "planned-hire",
  );
  // Undoing a discard puts the undoer's private change back over a removal others submitted, which a
  // private discard left and a submitted one's undo has just put back, so over the record as it is
  // live; anywhere else a removal there is a change since.
  const overRemoval =
    part?.of === "own" || (changeSet.kind === "discard" && changeSet.private);
  const teamDrafts = draftRecords.filter(
    ({ recordType }) => recordType === "feature-team",
  );
  if (teamDrafts.length > 0) {
    await undoTeamDrafts(transaction, actor, teamDrafts, changedSince);
  }
  const columnDrafts = draftRecords.filter(
    ({ recordType }) => recordType === "field",
  );
  const listKinds: readonly RecordType[] = [
    "list",
    "list-item",
    "choice-order",
  ];
  const listDrafts = draftRecords.filter(({ recordType }) =>
    listKinds.includes(recordType),
  );
  // Columns added are taken back first, so their new lists no longer have them to draw on; the
  // rest come back after the lists, so they have their lists to draw on.
  const addedColumns = columnDrafts.filter(
    ({ action, draft }) => draft && action === "created",
  );
  const otherColumns = columnDrafts.filter(
    (record) => !addedColumns.includes(record),
  );
  if (addedColumns.length > 0) {
    await undoColumnDrafts(transaction, actor, addedColumns, overRemoval);
  }
  if (listDrafts.length > 0) {
    await undoListDrafts(transaction, actor, listDrafts, overRemoval);
    await removeEmptyOrders(transaction, actor.user.id);
  }
  if (otherColumns.length > 0) {
    await undoColumnDrafts(transaction, actor, otherColumns, overRemoval);
  }
  const settingsDrafts = draftRecords.filter(
    ({ recordType }) => recordType === "planning-settings",
  );
  if (settingsDrafts.length > 0) {
    await undoSettingsDrafts(transaction, actor.user.id, settingsDrafts);
  }
  // Hires come before people, so undoing a fill puts a planned manager's hires back under it before
  // its person's Has reports mark comes off.
  if (hireDrafts.length > 0) {
    await undoHireDrafts(
      transaction,
      actor,
      hireDrafts,
      changedSince,
      overRemoval,
    );
  }
  if (personDrafts.length > 0) {
    await undoPersonDrafts(
      transaction,
      actor,
      await columnsWithAdded(transaction, actor.user.id),
      personDrafts,
      hireDrafts.map(({ id }) => id),
      overRemoval,
    );
  }
  // The people put back must still fit their columns as they are now.
  const restored = liveRecords.filter(
    (record) => record.recordType === "person" && record.action !== "created",
  );
  if (
    !(await peopleFitColumns(
      transaction,
      restored.map(({ id }) => id),
    ))
  ) {
    throw new ConflictError(changedSince);
  }
  // A private change a discard took back keeps the rejection it came back with.
  await keepRejections(
    transaction,
    actor.user.id,
    rows.flatMap((row) =>
      row.field === rejectedField &&
      row.takesBackOwn === true &&
      typeof row.oldValue === "string"
        ? [{ ...row, reason: row.oldValue }]
        : [],
    ),
  );
  await recordSensitiveChanges(transaction, actor.user.id, undoing);
  await recordHiringChanges(transaction, actor.user.id, undoing);
  await recordTeamDayChanges(transaction, actor.user.id, undoing);
  // What a discard's undo puts back as the undoer's own private change is their change again, not
  // an undo, so it counts for them as any other change of theirs once they submit it.
  return recordChanges(
    transaction,
    actor,
    undoing,
    "edit",
    undefined,
    undefined,
    part?.of === "own" ? undefined : changeSetId,
  );
}

// The kinds of record whose change sets are undone by rules of their own, outside the general
// transaction, each a change set holding one change: a message's, whose one rule reads the reader's
// pages before the change is made.
const undoneAlone = new Map<
  RecordType,
  (
    database: Database,
    actor: Actor,
    change: StoredChange,
  ) => Promise<string | null>
>([["message", undoMessageChange]]);

// The change to a record of a kind a change set made, if it changed one.
async function changeOfTypeIn(
  database: Pick<Database, "select">,
  changeSetId: string,
  recordType: RecordType,
): Promise<StoredChange | undefined> {
  const [found] = await database
    .select()
    .from(changes)
    .where(
      and(
        eq(changes.changeSetId, changeSetId),
        eq(changes.recordType, recordType),
      ),
    )
    .limit(1);
  return found;
}

// Whether a change set discarded drafts, and was submitted.
async function isDiscard(
  transaction: Transaction,
  changeSetId: string,
): Promise<boolean> {
  const [found] = await transaction
    .select({ id: changeSets.id })
    .from(changeSets)
    .where(
      and(
        eq(changeSets.id, changeSetId),
        eq(changeSets.kind, "discard"),
        eq(changeSets.private, false),
      ),
    );
  return found !== undefined;
}

// The change set an undo of the one named undoes: the published copy that replaced it, if one did, as
// the changes taken back from it are already undone.
async function undoneAs(
  transaction: Transaction,
  actor: Actor,
  changeSetId: string,
): Promise<string> {
  const [found] = await transaction
    .select({ copy: publishedCopyId })
    .from(changeSets)
    .where(
      and(eq(changeSets.id, changeSetId), eq(changeSets.madeBy, actor.user.id)),
    );
  return found?.copy ?? changeSetId;
}

// Undoes a change set the actor made, and returns the change set that undid it.
export async function undoChangeSet(
  database: Database,
  actor: Actor,
  changeSetId: string,
): Promise<string | null> {
  for (const [recordType, undo] of undoneAlone) {
    const change = await changeOfTypeIn(database, changeSetId, recordType);
    if (change !== undefined) return undo(database, actor, change);
  }
  try {
    return await database.transaction(async (transaction) => {
      const undone = await undoneAs(transaction, actor, changeSetId);
      if (!(await isDiscard(transaction, undone))) {
        return undoIn(transaction, actor, undone);
      }
      // A discard takes effect at once, so undoing it puts the submitted draft back at once too,
      // and what was the undoer's own back as their private change.
      const submitted = await undoIn(transaction, actor, undone, {
        of: "submitted",
        after: null,
      });
      await submittedAtOnce(transaction, actor, submitted);
      const own = await undoIn(transaction, actor, undone, {
        of: "own",
        after: submitted,
      });
      return own ?? submitted;
    });
  } catch (error) {
    // Something the undo would put back conflicts with a change made since, such as a name now
    // taken or a choice now deleted.
    if (
      [
        databaseCodes.uniqueViolation,
        databaseCodes.foreignKeyViolation,
        databaseCodes.restrictViolation,
        databaseCodes.checkViolation,
      ].some((code) => hasDatabaseCode(error, code))
    ) {
      throw new ConflictError(changedSince);
    }
    throw error;
  }
}
