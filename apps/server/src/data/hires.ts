// SPDX-License-Identifier: Apache-2.0

// Drafting changes to the hiring plan: adding, changing, filling and removing planned hires, and
// resubmitting or discarding their drafts. Part of the data access layer.

import {
  type Database,
  listItems,
  plannedHireTemporaryNumbers,
} from "@fathom/db";
import {
  beforeFilling,
  type HireChange,
  type HireRequest,
  noSuch,
} from "@fathom/shared";
import { eq, sql } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  type Actor,
  requireSensitivityEdit,
  seesSensitivity,
} from "../access.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  refusedAmong,
  refuseRows,
  type RowRefused,
  rowsChecked,
} from "../errors.ts";
import { peopleAsked } from "./linked-records.ts";
import { hiddenReader } from "./listed-people.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { firstOfferedOrRefused } from "./built-in-lists.ts";
import { valueField, recordedValues } from "./values.ts";
import { type Change, recordChanges, type Transaction } from "./changes.ts";
import {
  addDrafts,
  lockDrafts,
  reopened,
  withoutOwnFields,
  writeDraft,
} from "./drafts.ts";
import { othersGivenBackIn } from "./discard-give-back.ts";
import {
  actionTo,
  asDraft,
  clearedRejection,
  type Draft,
  drafted,
  draftFields,
  type Recorded,
  requireRejected,
  tidy,
} from "./draft-records.ts";
import {
  valuesOf,
  checkedColumnValues,
  checkedValues,
  choicesAskedFor,
} from "./person-fields.ts";
import { text } from "./reporting.ts";
import {
  hireChanges,
  hireSensitivities,
  readHireTier,
  recordHiringChanges,
  recordType,
  rejectionTier,
  requireHireEdits,
} from "./hire-fields.ts";
import { readHireDrafts, readLiveHires } from "./hire-reads.ts";
import { takenIdRows } from "./person-checks.ts";
import { refuseDiscardingOthers } from "./record-discards.ts";
import {
  checkHireChange,
  checkHireRemoval,
  refuseUnfillable,
} from "./hire-draft-checks.ts";
import {
  refuseChangingFill,
  requireHiringEdit,
  requisitionTaken,
  unfilled,
} from "./hire-checks.ts";
import { publishedUnder, withSetBack } from "./discard-parts.ts";

// A new temporary number, never used before.
async function nextTemporaryNumber(transaction: Transaction): Promise<number> {
  const { rows } = await transaction.execute<{ number: string }>(
    sql`SELECT nextval(${`"fathom"."${String(plannedHireTemporaryNumbers.seqName)}"`}::regclass) AS number`,
  );
  return Number(rows[0]?.number);
}

// The hire's ID as a change makes it: a requisition given replaces the temporary number, and one
// cleared gives the hire a new temporary number.
async function idAsChanged(
  transaction: Transaction,
  hire: Recorded,
  requisition: string | null | undefined,
): Promise<Pick<Recorded, "requisition" | "temporaryNumber">> {
  const current = text(hire.requisition);
  if (requisition === undefined || requisition === current) {
    return {
      requisition: current,
      temporaryNumber:
        typeof hire.temporaryNumber === "number" ? hire.temporaryNumber : null,
    };
  }
  if (requisition !== null) return { requisition, temporaryNumber: null };
  return {
    requisition: null,
    temporaryNumber: await nextTemporaryNumber(transaction),
  };
}

const noHire = noSuch("planned hire");
const toBeRemoved =
  "This planned hire is drafted to be removed. Discard that draft to change the planned hire.";

// The refusals of hires asked for together whose requisition someone else has, live or in a draft,
// or that two of them share, so each is named before any is drafted.
async function requisitionRefusals(
  transaction: Transaction,
  requests: readonly HireRequest[],
  editor: string,
): Promise<RowRefused[]> {
  const named = requests.flatMap(({ requisition }, row) =>
    typeof requisition === "string" ? [{ row, requisition }] : [],
  );
  const taken = await takenIdRows(
    transaction,
    named.map(({ requisition }) => requisition),
    [],
    editor,
  );
  return refusedAmong(
    named,
    taken.map((row) => ({ row, error: requisitionTaken() })),
  );
}

// Drafts adding the hires asked for, together in one change, so they are undone together, or none
// of them when any is refused.
export async function createHires(
  database: Database,
  actor: Actor,
  requests: readonly HireRequest[],
): Promise<{ ids: string[]; changeSetId: string | null }> {
  requireHiringEdit(actor);
  return database.transaction(async (transaction) => {
    // Every hire needs a position and a state, so one who cannot see either cannot add hires.
    const columns = await columnsWithAdded(transaction, actor.user.id, true);
    const tierOf = await readHireTier(transaction, columns);
    if (!seesSensitivity(actor, tierOf("positionId"))) {
      throw new ForbiddenError(
        "Every planned hire needs a position, and this role can't see positions.",
      );
    }
    if (!seesSensitivity(actor, tierOf("stateId"))) {
      throw new ForbiddenError(
        "Every planned hire needs a state, and this role can't see hiring states.",
      );
    }
    await lockDrafts(transaction);
    const known = await choicesAskedFor(transaction, actor.user.id, requests);
    const hidden = hiddenReader(transaction, actor, "people");
    await hidden.among(peopleAsked(columns, requests));
    const taken = await requisitionRefusals(
      transaction,
      requests,
      actor.user.id,
    );
    const takenRows = new Set(taken.map(({ row }) => row));
    const unrefused = requests.flatMap((request, row) =>
      takenRows.has(row) ? [] : [{ row, request }],
    );
    const checked = await rowsChecked(unrefused, async ({ request }) => {
      const id = randomUUID();
      // Notes left empty are left out.
      const after: Recorded = tidy({
        name: request.name,
        requisition: request.requisition,
        temporaryNumber:
          request.requisition === null
            ? await nextTemporaryNumber(transaction)
            : null,
        positionId: request.positionId,
        targetDate: request.targetDate,
        stateId:
          request.stateId ??
          (await firstOfferedOrRefused(
            transaction,
            "hiring-states",
            "proposed",
          )),
        managerId: request.managerId,
        // Left out unless marked, as a new person's mark is.
        ...(request.isManager ? { isManager: true } : {}),
        filledBy: null,
        ...recordedValues(
          checkedValues(columns, known, request.values, undefined),
        ),
        ...(await checkedColumnValues(transaction, actor, columns, request, {
          hidden,
        })),
      });
      // Each hire is drafted before it is checked, and before the next, so the checks of each read
      // those asked for before it, as drafts.
      await addDrafts(transaction, actor.user.id, recordType, [
        { id, fields: after },
      ]);
      const changes = asDraft(
        await checkHireChange({
          transaction,
          actor,
          tierOf,
          id,
          live: undefined,
          hire: undefined,
          after,
        }),
      );
      return { id, changes };
    });
    refuseRows(
      [...taken, ...refusedAmong(unrefused, checked.refused)],
      requests.length,
    );
    const added = checked.passed.map(({ made }) => made);
    const ids = added.map(({ id }) => id);
    const made = added.flatMap(({ changes }) => changes);
    await recordHiringChanges(transaction, actor.user.id, made);
    return {
      ids,
      changeSetId: await recordChanges(transaction, actor, made),
    };
  });
}

// A hire as it is and as the actor's draft makes it, locked for a change, refusing one that is
// neither live nor in a draft the actor sees.
async function lockDraftedHire(
  transaction: Transaction,
  actor: Actor,
  id: string,
): Promise<{
  before: Recorded | undefined;
  draft: Draft | undefined;
  hire: Recorded | undefined;
}> {
  const before = (await readLiveHires(transaction, [id], true)).get(id);
  const draft = (await readHireDrafts(transaction, [id], actor.user.id)).get(
    id,
  );
  if (before === undefined && draft === undefined) {
    throw new NotFoundError(noHire);
  }
  return { before, draft, hire: drafted(before, draft) };
}

// Drafts a change to some of a hire's details, or a move to another state, in any order.
export async function updateHire(
  database: Database,
  actor: Actor,
  id: string,
  change: HireChange,
): Promise<string | null> {
  requireHiringEdit(actor);
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const { before, draft, hire } = await lockDraftedHire(
      transaction,
      actor,
      id,
    );
    if (hire === undefined) throw new ConflictError(toBeRemoved);
    await refuseChangingFill(
      transaction,
      actor,
      before,
      hire,
      new Set(Object.keys(change)),
    );
    const columns = await columnsWithAdded(transaction, actor.user.id, true);
    const known = await choicesAskedFor(transaction, actor.user.id, [change]);
    const changedValues = checkedValues(
      columns,
      known,
      change.values ?? {},
      valuesOf(hire),
    );
    const unmarked = Object.fromEntries(
      Object.entries(hire).filter(([field]) => field !== "isManager"),
    );
    const marked = change.isManager ?? hire.isManager === true;
    // Columns left with nothing chosen are left out.
    const after: Recorded = tidy({
      ...unmarked,
      ...(marked ? { isManager: true } : {}),
      ...(change.name === undefined ? {} : { name: change.name }),
      ...(await idAsChanged(transaction, hire, change.requisition)),
      ...(change.positionId === undefined
        ? {}
        : { positionId: change.positionId }),
      ...(change.targetDate === undefined
        ? {}
        : { targetDate: change.targetDate }),
      ...(change.stateId === undefined ? {} : { stateId: change.stateId }),
      ...(change.managerId === undefined
        ? {}
        : { managerId: change.managerId }),
      ...Object.fromEntries(
        [...changedValues].map(([fieldId, choiceIds]) => [
          valueField(fieldId),
          choiceIds,
        ]),
      ),
      ...(await checkedColumnValues(transaction, actor, columns, change, {
        hidden: hiddenReader(transaction, actor, "people"),
        current: hire,
        record: { kind: recordType, id, live: before },
      })),
    });
    const tierOf = await readHireTier(transaction, columns);
    const made = await checkHireChange({
      transaction,
      actor,
      tierOf,
      id,
      live: before,
      hire,
      after,
    });
    if (made.length === 0) return null;
    const all = [
      ...asDraft(made),
      ...clearedRejection(id, rejectionTier(tierOf), before, draft, recordType),
    ];
    await writeDraft(transaction, actor.user.id, recordType, id, before, after);
    await recordHiringChanges(transaction, actor.user.id, all);
    return recordChanges(transaction, actor, all);
  });
}

const notApproved =
  "This planned hire isn't approved yet. Move it to an approved state first.";

// The hire asked to be filled, as the actor's draft makes it, with it as it is live: one not drafted
// to be removed or already filled, with no rejected draft, whose changes a fill would otherwise send
// for approval again, and in a state meaning Open.
export async function fillableHire(
  transaction: Transaction,
  actor: Actor,
  id: string,
): Promise<{ before: Recorded | undefined; hire: Recorded }> {
  requireHiringEdit(actor);
  const { before, draft, hire } = await lockDraftedHire(transaction, actor, id);
  if (hire === undefined) {
    throw new ConflictError(
      "This planned hire is drafted to be removed. Discard that draft to fill the planned hire.",
    );
  }
  if (draft?.state === "rejected") {
    throw new ConflictError(
      "This planned hire has a rejected draft. Discard it or send it again first.",
    );
  }
  refuseUnfillable(before, hire);
  const [state] = await transaction
    .select({ meaning: listItems.meaning })
    .from(listItems)
    .where(eq(listItems.id, String(hire.stateId)));
  if (state?.meaning !== "open") throw new ConflictError(notApproved);
  return { before, hire };
}

// Drafts the hire filled by the person given, keeping the rest of its draft, and returns the changes
// made, for the caller to record. A manager given for the person is drafted on the hire too, so the
// fill's draft of the person is known by matching the hire's manager.
export async function draftHireFilled(
  transaction: Transaction,
  actor: Actor,
  filled: {
    id: string;
    before: Recorded | undefined;
    hire: Recorded;
    managerId: string | null | undefined;
  },
  personId: string,
): Promise<Change[]> {
  const { id, before, hire, managerId } = filled;
  const after: Recorded = {
    ...hire,
    filledBy: personId,
    ...(managerId === undefined ? {} : { managerId }),
  };
  const tierOf = await readHireTier(transaction);
  const made = asDraft(hireChanges(id, "changed", hire, after, tierOf));
  requireHireEdits(actor, made);
  await writeDraft(transaction, actor.user.id, recordType, id, before, after);
  return made;
}

// Drafts the hires not yet filled that report to a planned manager moving to the person who fills
// it, and returns the changes made, for the caller to record. None of them may have a draft.
export async function draftReportsMoved(
  transaction: Transaction,
  actor: Actor,
  managerId: string,
  personId: string,
): Promise<Change[]> {
  const live = await readLiveHires(transaction);
  const draftsNow = await readHireDrafts(transaction, undefined, actor.user.id);
  // A hire reporting to the planned manager, live or in a draft the actor sees, that has a draft of
  // its own is refused, so every draft the fill writes holds only the fill.
  if (
    [...draftsNow].some(
      ([id, draft]) =>
        live.get(id)?.managerId === managerId ||
        drafted(live.get(id), draft)?.managerId === managerId,
    )
  ) {
    throw new ConflictError(
      `A draft changes a planned hire reporting to this one. ${beforeFilling(1)}`,
    );
  }
  const reports = [...live].flatMap(([id, hire]) =>
    hire.managerId === managerId && unfilled(hire) ? [{ id, hire }] : [],
  );
  const tierOf = await readHireTier(transaction);
  const made: Change[] = [];
  for (const { id, hire } of reports) {
    const after: Recorded = { ...hire, managerId: personId };
    made.push(...asDraft(hireChanges(id, "changed", hire, after, tierOf)));
    await writeDraft(transaction, actor.user.id, recordType, id, hire, after);
  }
  requireHireEdits(actor, made);
  return made;
}

// Puts the fields named of a hire's draft back as they are live, keeping the rest of the draft, as
// taking a fill back out of it does, and returns the changes made, for the caller to record. A fill
// never submitted is only the user's own, so what others have submitted stays.
export async function draftHireAsLive(
  transaction: Transaction,
  actor: Actor,
  id: string,
  fields: readonly string[],
  isSubmitted: boolean,
): Promise<Change[]> {
  requireHiringEdit(actor);
  const { before, draft, hire } = await lockDraftedHire(transaction, actor, id);
  // A fill is taken out only of hires it changes, which it never removes.
  const now = hire as Recorded;
  const tierOf = await readHireTier(transaction);
  if (!isSubmitted) {
    const { record, hasOthers } = await withoutOwnFields(
      transaction,
      actor.user.id,
      recordType,
      id,
      before as Recorded,
      fields,
    );
    const own = asDraft(hireChanges(id, "changed", now, record, tierOf));
    requireHireEdits(actor, own);
    return own.map((change) => ({
      ...change,
      keepsDraft: hasOthers,
      takesBackOwn: true,
    }));
  }
  const after = tidy({
    ...now,
    ...Object.fromEntries(
      // The fields are the hire's own, named by the caller.
      // eslint-disable-next-line security/detect-object-injection
      fields.map((field) => [field, before?.[field] ?? null]),
    ),
  });
  const made = [
    ...asDraft(hireChanges(id, "changed", now, after, tierOf)),
    ...clearedRejection(id, rejectionTier(tierOf), before, draft, recordType),
  ];
  requireHireEdits(actor, made);
  await writeDraft(transaction, actor.user.id, recordType, id, before, after);
  return made;
}

// Drafts removing a hire, which is how a hire is cancelled; removing one only drafted to be added
// discards that draft. Filled hires are refused, since the person who filled one is kept with it, as
// are hires that lead a feature team, today or later, or that a team's draft names.
export async function deleteHire(
  database: Database,
  actor: Actor,
  id: string,
): Promise<string | null> {
  requireHiringEdit(actor);
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const { before, draft, hire } = await lockDraftedHire(
      transaction,
      actor,
      id,
    );
    if (hire === undefined) return null;
    if (before === undefined) {
      await refuseDiscardingOthers(transaction, actor, recordType, id);
    }
    const tierOf = await readHireTier(transaction);
    const made = [
      ...asDraft(
        await checkHireRemoval(transaction, actor, tierOf, id, before, hire),
      ),
      ...clearedRejection(id, rejectionTier(tierOf), before, draft, recordType),
    ];
    // The rejection cleared may hold a class the removal's own changes don't.
    requireHireEdits(actor, made);
    await writeDraft(
      transaction,
      actor.user.id,
      recordType,
      id,
      before,
      undefined,
    );
    await recordHiringChanges(transaction, actor.user.id, made);
    return recordChanges(
      transaction,
      actor,
      made,
      before === undefined ? "discard" : "edit",
    );
  });
}

// Sends a rejected draft for approval again, within a change already under way with drafts locked,
// and returns the changes made, for the caller to record.
export async function resubmitHireDraftIn(
  transaction: Transaction,
  actor: Actor,
  id: string,
): Promise<Change[]> {
  requireHiringEdit(actor);
  const { before, draft } = await lockDraftedHire(transaction, actor, id);
  requireRejected(draft);
  const tierOf = await readHireTier(transaction);
  // Resubmitting sends every change the draft holds, so it needs the right to make each of them.
  for (const field of draftFields(before, draft)) {
    for (const sensitivity of hireSensitivities(field, [tierOf(field)])) {
      requireSensitivityEdit(actor, sensitivity);
    }
  }
  const made = clearedRejection(
    id,
    rejectionTier(tierOf),
    before,
    draft,
    recordType,
  );
  await reopened(transaction, recordType, id);
  return made;
}

// Discards a hire's draft, within a change already under way with drafts locked, and returns the
// changes made, for the caller to record.
export async function discardHireDraftIn(
  transaction: Transaction,
  actor: Actor,
  id: string,
): Promise<Change[]> {
  requireHiringEdit(actor);
  const { before, draft, hire } = await lockDraftedHire(transaction, actor, id);
  if (draft === undefined) {
    throw new NotFoundError("This planned hire has no draft.");
  }
  const action = actionTo(hire, before);
  const tierOf = await readHireTier(transaction);
  const made = [
    ...asDraft(
      withSetBack(
        (from) => hireChanges(id, action, from, before, tierOf),
        hire,
        publishedUnder(before, draft),
      ),
    ),
    ...clearedRejection(id, rejectionTier(tierOf), before, draft, recordType),
  ];
  requireHireEdits(actor, made);
  await othersGivenBackIn(transaction, actor, recordType, [id], () => before);
  await writeDraft(transaction, actor.user.id, recordType, id, before, before);
  return made;
}
