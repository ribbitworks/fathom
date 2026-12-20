// SPDX-License-Identifier: Apache-2.0

// Drafting people added, changed and removed, and resubmitting or discarding their drafts. Part of
// the data access layer.

import { type Database } from "@fathom/db";
import { type PersonChange, type PersonRequest } from "@fathom/shared";
import { randomUUID } from "node:crypto";
import {
  type Actor,
  requirePermission,
  requireSensitivityEdit,
  seesSensitivity,
} from "../access.ts";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  refusalOf,
  refuseRows,
  type RowRefused,
  rowsChecked,
} from "../errors.ts";
import { type Change, recordChanges, type Transaction } from "./changes.ts";
import {
  addPersonDrafts,
  lockDrafts,
  readPersonDrafts,
  withoutOwnFields,
  reopened,
  writePersonDraft,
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
import { peopleAsked } from "./linked-records.ts";
import { hiddenReader, refuseHidden } from "./listed-people.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { readToday } from "./settings.ts";
import { refuseDiscardingOthers } from "./record-discards.ts";
import { changedReporting, defaultFrom, readLines, text } from "./reporting.ts";
import { datedChangeOf, datedDayFieldsOf, datedDays } from "./dated-changes.ts";
import { currentDaysOf } from "./dated-values.ts";
import { readPlannedValues, withoutSameValues } from "./coming-values.ts";
import { withoutSameLines } from "./planned-lines.ts";
import {} from "./reporting-refusals.ts";
import { type ColumnInfo, valueField } from "./values.ts";
import {
  noPerson,
  detailFields,
  recorded,
  withMark,
  valuesOf,
  personChanges,
  recordSensitiveChanges,
  type PersonRow,
  choicesAskedFor,
  checkedValues,
  checkedColumnValues,
} from "./person-fields.ts";
import { duplicateEmployeeId } from "./drafted-values.ts";
import { draftTiers } from "./person-tiers.ts";
import { refuseChangingFilled } from "./hire-checks.ts";
import { checkBuiltInChoice } from "./built-in-lists.ts";
import { readManagers } from "./reporting.ts";
import { takenTeamNameRows, teamNameTaken } from "./reporting-refusals.ts";
import { readLive } from "./people-reads.ts";
import {
  checkPersonChange,
  checkPersonRemoval,
  requireEdits,
  takenIdRows,
} from "./person-checks.ts";

const toBeRemoved =
  "This person is drafted to be removed. Discard that draft to change their details.";

// Drafts adding people, all saved together, and returns them with the change set they were saved
// in.

export async function createPeople(
  database: Database,
  actor: Actor,
  requests: readonly PersonRequest[],
  asOf?: string,
): Promise<{ ids: string[]; changeSetId: string | null }> {
  requirePermission(actor, "people:edit");
  const today = asOf ?? (await readToday(database));
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const { ids, made } = await draftNewPeople(
      transaction,
      actor,
      requests,
      today,
    );
    await recordSensitiveChanges(transaction, actor.user.id, made);
    return {
      ids,
      changeSetId: await recordChanges(transaction, actor, made),
    };
  });
}

// The refusals of people added at once that are checked together, so many cost few reads: each row
// whose position isn't offered, whose Employee ID someone else has, or whose team name another team
// has, or that two of them share.
async function batchRefusals(
  transaction: Transaction,
  editor: string,
  requests: readonly PersonRequest[],
  ids: readonly string[],
): Promise<RowRefused[]> {
  const refused: RowRefused[] = [];
  for (const positionId of new Set(requests.map((one) => one.positionId))) {
    const error = await refusalOf(() =>
      checkBuiltInChoice(transaction, "positions", positionId),
    );
    if (error === undefined) continue;
    for (const [row, request] of requests.entries()) {
      if (request.positionId === positionId) refused.push({ row, error });
    }
  }
  for (const row of await takenIdRows(
    transaction,
    requests.map(({ employeeId }) => employeeId),
    [],
    editor,
  )) {
    refused.push({
      row,
      error: new ConflictError(duplicateEmployeeId, "employeeId"),
    });
  }
  const named = requests.flatMap(({ teamName }, row) =>
    typeof teamName === "string"
      ? // Fresh for each row.
        // eslint-disable-next-line security/detect-object-injection
        [{ row, id: ids[row] as string, name: teamName }]
      : [],
  );
  for (const one of await takenTeamNameRows(transaction, named, editor)) {
    refused.push({
      // Each taken row is one named.
      // eslint-disable-next-line security/detect-object-injection
      row: (named[one] as { row: number }).row,
      error: new ConflictError(teamNameTaken),
    });
  }
  return refused;
}

// Drafts adding people, within a change already under way with drafts locked, and returns them with
// the changes made, for the caller to record. A request may carry values checked when they were
// given, such as a planned hire's as it is filled, which aren't checked against the editor's sight.
export async function draftNewPeople(
  transaction: Transaction,
  actor: Actor,
  requests: readonly (PersonRequest & { carried?: Recorded })[],
  today: string,
): Promise<{ ids: string[]; made: Change[] }> {
  requirePermission(actor, "people:edit");
  const columns = await columnsWithAdded(transaction, actor.user.id, true);
  if (!seesSensitivity(actor, columns.positionTier)) {
    throw new ForbiddenError(
      "Every person needs a position, and this role can't see positions.",
    );
  }
  const known = await choicesAskedFor(transaction, actor.user.id, requests);
  const hidden = hiddenReader(transaction, actor, "people");
  await hidden.among(peopleAsked(columns, requests));
  const ids = requests.map(() => randomUUID());
  const asked = await rowsChecked(requests, async (request, index) => {
    // Fresh for each row.
    // eslint-disable-next-line security/detect-object-injection
    const id = ids[index] as string;
    const values = checkedValues(columns, known, request.values, undefined);
    const columnValues = await checkedColumnValues(
      transaction,
      actor,
      columns,
      request,
      { hidden },
    );
    const row: PersonRow = {
      id,
      preferredName: request.preferredName,
      employeeId: request.employeeId,
      positionId: request.positionId,
      startDate: request.startDate ?? null,
      endDate: request.endDate ?? null,
      isManager: request.isManager ?? false,
      stateId: request.stateId ?? null,
    };
    // Notes left empty are left out.
    return {
      id,
      fields: tidy({
        ...recorded(row, values),
        ...columnValues,
        ...request.carried,
        ...(request.managerId == null
          ? {}
          : {
              managerId: request.managerId,
              managerFrom:
                request.managerFrom ??
                defaultFrom({ startDate: row.startDate }, today),
            }),
        ...(request.teamName == null ? {} : { teamName: request.teamName }),
      }),
    };
  });
  // Every row goes through every check, those refused already too, so one add names every refusal.
  const refused = [
    ...asked.refused,
    ...(await batchRefusals(transaction, actor.user.id, requests, ids)),
  ];
  const managers = await readManagers(
    transaction,
    requests.map(({ managerId }) => managerId ?? null),
    actor.user.id,
    today,
  );
  const added = asked.made.flatMap((one, row) =>
    one === undefined ? [] : [{ ...one, row }],
  );
  const checked = await rowsChecked(added, async ({ id, fields }) =>
    checkPersonChange({
      transaction,
      actor,
      columns,
      id,
      live: undefined,
      person: undefined,
      after: fields,
      today,
      batch: { managers },
    }),
  );
  refuseRows(
    [
      ...refused,
      ...checked.refused.map(({ row, error }) => ({
        // Each checked row is one added.
        // eslint-disable-next-line security/detect-object-injection
        row: (added[row] as { row: number }).row,
        error,
      })),
    ],
    requests.length,
  );
  const made = checked.made.flatMap((changes) => changes ?? []);
  await addPersonDrafts(
    transaction,
    actor.user.id,
    added.map(({ id, fields }) => ({ id, fields })),
  );
  return { ids: added.map(({ id }) => id), made: asDraft(made) };
}

// A person as they are and as the actor's draft makes them, locked for a change, refusing someone
// who is neither live nor in a draft the actor sees.
async function lockDrafted(
  transaction: Transaction,
  actor: Actor,
  columns: readonly ColumnInfo[],
  id: string,
  today?: string,
): Promise<{
  before: Recorded | undefined;
  draft: Draft | undefined;
  person: Recorded | undefined;
}> {
  const before = (
    await readLive(transaction, columns, { ids: [id], lock: true, asOf: today })
  ).get(id);
  const draft = (await readPersonDrafts(transaction, [id], actor.user.id)).get(
    id,
  );
  if (before === undefined && draft === undefined) {
    throw new NotFoundError(noPerson);
  }
  return { before, draft, person: drafted(before, draft) };
}

// Drafts a change to some of a person's details; each column named has its choices replaced.
export async function updatePerson(
  database: Database,
  actor: Actor,
  id: string,
  change: PersonChange,
  asOf?: string,
): Promise<string | null> {
  requirePermission(actor, "people:edit");
  const today = asOf ?? (await readToday(database));
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const all = await draftPersonChange(transaction, actor, id, change, today);
    if (all.length === 0) return null;
    await recordSensitiveChanges(transaction, actor.user.id, all);
    return recordChanges(transaction, actor, all);
  });
}

// Drafts a change to some of a person's details, within a change already under way with drafts
// locked, and returns the changes made, for the caller to record: none when it changes nothing.
export async function draftPersonChange(
  transaction: Transaction,
  actor: Actor,
  id: string,
  change: PersonChange,
  today: string,
): Promise<Change[]> {
  requirePermission(actor, "people:edit");
  const columns = await columnsWithAdded(transaction, actor.user.id, true);
  const { before, draft, person } = await lockDrafted(
    transaction,
    actor,
    columns,
    id,
    today,
  );
  if (person === undefined) {
    if (before === undefined) throw new NotFoundError(noPerson);
    throw new ConflictError(toBeRemoved);
  }
  refuseHidden(actor, before ?? person, today);
  // What a fill waiting for approval sets on its person is kept until the fill is discarded.
  await refuseChangingFilled(
    transaction,
    id,
    new Set(Object.keys(change)),
    actor.user.id,
  );
  const known = await choicesAskedFor(transaction, actor.user.id, [change]);
  const changedValues = checkedValues(
    columns,
    known,
    change.values ?? {},
    valuesOf(person),
  );
  const details = Object.fromEntries(
    detailFields.flatMap((field) =>
      // The field is one of the fixed details named above.
      // eslint-disable-next-line security/detect-object-injection
      change[field] === undefined ? [] : [[field, change[field]]],
    ),
  );
  const days = datedDays(
    actor,
    datedChangeOf(change, columns),
    {
      start: text(person.startDate),
      end: text(person.endDate),
      added: before === undefined,
      current:
        (await currentDaysOf(transaction, [id], today)).get(id) ?? new Map(),
      dated: datedDayFieldsOf(columns),
      columns,
    },
    today,
  );
  // Columns left with nothing chosen are left out.
  const marked = withMark(
    tidy({
      ...person,
      ...details,
      ...Object.fromEntries(
        [...changedValues].map(([fieldId, choiceIds]) => [
          valueField(fieldId),
          choiceIds,
        ]),
      ),
      ...(await checkedColumnValues(transaction, actor, columns, change, {
        hidden: hiddenReader(transaction, actor, "people"),
        current: person,
        record: { kind: "person", id, live: before },
      })),
      ...changedReporting(person, change, today),
      ...days,
    }),
    before,
  );
  // A detail changed from today keeps no day from an earlier change.
  const undated = new Set(
    Object.entries(days).flatMap(([field, day]) =>
      day === undefined ? [field] : [],
    ),
  );
  const dated = Object.fromEntries(
    Object.entries(marked).filter(([field]) => !undated.has(field)),
  );
  const after =
    before === undefined
      ? dated
      : withoutSameValues(
          withoutSameLines(
            dated,
            before,
            (await readLines(transaction, [id])).get(id) ?? [],
            today,
          ),
          before,
          (await readPlannedValues(transaction, today, [id])).get(id),
          today,
        );
  const made = await checkPersonChange({
    transaction,
    actor,
    columns,
    id,
    live: before,
    person,
    after,
    today,
  });
  if (made.length === 0) return [];
  const all = [
    ...asDraft(made),
    ...clearedRejection(id, draftTiers(columns, before, draft), before, draft),
  ];
  await writePersonDraft(transaction, actor.user.id, id, before, after);
  return all;
}

// Puts the fields named of a person's draft back as they are live, keeping the rest of the draft, as
// taking a fill back out of it does, and returns the changes made, for the caller to record. A fill
// never submitted is only the user's own, so what others have submitted stays.
export async function draftPersonAsLive(
  transaction: Transaction,
  actor: Actor,
  id: string,
  fields: readonly string[],
  isSubmitted: boolean,
): Promise<Change[]> {
  requirePermission(actor, "people:edit");
  const columns = await columnsWithAdded(transaction, actor.user.id, true);
  const { before, draft, person } = await lockDrafted(
    transaction,
    actor,
    columns,
    id,
  );
  // A fill is taken out only of someone live it changes, whom it never removes.
  const live = before as Recorded;
  const now = person as Recorded;
  if (!isSubmitted) {
    const { record, hasOthers } = await withoutOwnFields(
      transaction,
      actor.user.id,
      "person",
      id,
      live,
      fields,
    );
    const own = asDraft(personChanges(columns, id, "changed", now, record));
    requireEdits(actor, own);
    return own.map((change) => ({
      ...change,
      keepsDraft: hasOthers,
      takesBackOwn: true,
    }));
  }
  const after = withMark(
    tidy({
      ...Object.fromEntries(
        Object.entries(now).filter(([field]) => !fields.includes(field)),
      ),
      ...Object.fromEntries(
        Object.entries(live).filter(([field]) => fields.includes(field)),
      ),
    }),
    live,
  );
  const made = [
    ...asDraft(personChanges(columns, id, "changed", now, after)),
    ...clearedRejection(id, draftTiers(columns, before, draft), before, draft),
  ];
  requireEdits(actor, made);
  await writePersonDraft(transaction, actor.user.id, id, before, after);
  return made;
}

// Drafts removing a person entered by mistake, recording everything they held; removing someone
// only drafted to be added discards that draft. People who leave are given an end date instead.
// Nobody who is or was anyone's manager can be removed, nor anyone a planned hire names, as its
// manager or as who filled it, nor anyone a plan record names, such as a project's owner.
export async function deletePerson(
  database: Database,
  actor: Actor,
  id: string,
): Promise<string | null> {
  requirePermission(actor, "people:edit");
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const columns = await columnsWithAdded(transaction, actor.user.id, true);
    const { before, draft, person } = await lockDrafted(
      transaction,
      actor,
      columns,
      id,
    );
    refuseHidden(
      actor,
      before ?? (person as Recorded),
      await readToday(transaction),
    );
    // Already drafted to be removed.
    if (person === undefined) return null;
    if (before === undefined) {
      await refuseDiscardingOthers(transaction, actor, "person", id);
    }
    const made = [
      ...asDraft(
        await checkPersonRemoval(
          transaction,
          actor,
          columns,
          id,
          before,
          person,
        ),
      ),
      ...clearedRejection(
        id,
        draftTiers(columns, before, draft),
        before,
        draft,
      ),
    ];
    // The rejection cleared may hold a class the removal's own changes don't.
    requireEdits(actor, made);
    await writePersonDraft(transaction, actor.user.id, id, before, undefined);
    await recordSensitiveChanges(transaction, actor.user.id, made);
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
export async function resubmitPersonDraftIn(
  transaction: Transaction,
  actor: Actor,
  id: string,
): Promise<Change[]> {
  requirePermission(actor, "people:edit");
  const columns = await columnsWithAdded(transaction, actor.user.id, true);
  const { before, draft } = await lockDrafted(transaction, actor, columns, id);
  requireRejected(draft);
  const tierOf = draftTiers(columns, before, draft);
  // Resubmitting sends every change the draft holds, so it needs the right to make each of them.
  for (const field of draftFields(before, draft)) {
    requireSensitivityEdit(actor, tierOf(field));
  }
  const made = clearedRejection(id, tierOf, before, draft);
  await reopened(transaction, "person", id);
  return made;
}

// Discards a person's draft, within a change already under way with drafts locked, and returns the
// changes made, for the caller to record.
export async function discardPersonDraftIn(
  transaction: Transaction,
  actor: Actor,
  id: string,
): Promise<Change[]> {
  requirePermission(actor, "people:edit");
  const columns = await columnsWithAdded(transaction, actor.user.id, true);
  const { before, draft, person } = await lockDrafted(
    transaction,
    actor,
    columns,
    id,
  );
  if (draft === undefined) {
    throw new NotFoundError("This person has no draft.");
  }
  const action = actionTo(person, before);
  const made = [
    ...asDraft(personChanges(columns, id, action, person, before)),
    ...clearedRejection(id, draftTiers(columns, before, draft), before, draft),
  ];
  requireEdits(actor, made);
  await othersGivenBackIn(transaction, actor, "person", [id], () => before);
  await writePersonDraft(transaction, actor.user.id, id, before, before);
  return made;
}
