// SPDX-License-Identifier: Apache-2.0

// Approving and rejecting drafts, one at a time or several at once, all in one change set. Part of
// the data access layer.

import { checkAllocationsAsked, removeAllocationsOf } from "./allocations.ts";
import { checkRecordsAsked } from "./projects.ts";
import {
  type Database,
  databaseCodes,
  drafts,
  fieldOfValue,
  fieldValues,
  hasDatabaseCode,
  inChunks,
  insertPeople,
  people,
  type PersonAdded,
  type DatedDetails,
} from "@fathom/db";
import {
  type Asking,
  draftKeysOf,
  draftKey,
  draftKeyParts,
  type DraftsRequest,
  seesEmployment,
} from "@fathom/shared";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import {
  type Actor,
  requireAnyPermission,
  requirePermission,
} from "../access.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import { type Change, recordChanges, type Transaction } from "./changes.ts";
import {
  type Draft,
  drafted,
  draftTier,
  fitsColumns,
  type Recorded,
  refuseRejected,
  rejectionChange,
  unseenDraft,
} from "./draft-records.ts";
import { lockDrafts, readPersonDrafts } from "./drafts.ts";
import { rejectedIn } from "./rejected-drafts.ts";
import {
  draftKeys,
  readDraftAuthors,
  refuseOwnDrafts,
} from "./draft-makers.ts";
import { readRecordsShown, sightOfDraft } from "./linked-people.ts";
import {
  refuseLinkedRemovals,
  dropPastLinksTo,
  removePrivateLinksTo,
} from "./linked-records.ts";
import { readDecided, refuseBeyondRole } from "./draft-deciders.ts";
import { currentOn, readLive } from "./people-reads.ts";
import { personChanges, recordSensitiveChanges } from "./person-fields.ts";
import { requiredOf, seesPersonField, draftTiers } from "./person-tiers.ts";
import {
  approveColumnDrafts,
  asksForColumns,
  rejectColumnDrafts,
} from "./column-approvals.ts";
import { columnsWithAdded } from "./added-columns.ts";
import {
  refuseTakenAlongBeyondRole,
  refuseUsedAcross,
  withUsedAcross,
} from "./draft-uses.ts";
import { teamsBeforeFills, withFills } from "./fills.ts";
import {
  approveTeamsIn,
  checkTeamsAsked,
  rejectTeamsIn,
} from "./feature-team-decisions.ts";
import {
  onTeamsRefusals,
  refuseRemovingOnTeams,
} from "./feature-team-removals.ts";
import { recordTeamDayChanges } from "./feature-team-days.ts";
import { applyReporting } from "./reporting.ts";
import {
  refuseRemovingManagers,
  refuseUnmarkingManagers,
} from "./reporting-refusals.ts";
import {
  approveListDrafts,
  asksForLists,
  rejectListDrafts,
} from "./list-approvals.ts";
import { approveRecordDrafts, rejectRecordDrafts } from "./record-decisions.ts";
import { readOnce } from "./planning-records.ts";
import { kindOf, readRecordsState, refuseRemovingNamed } from "./records.ts";
import {
  insertLiveValues,
  insertValues,
  inListOrder,
  readColumns,
  valueRows,
} from "./values.ts";
import { readToday } from "./settings.ts";
import { detailOfField, valueDayField } from "./dated-changes.ts";
import {
  type ColumnValueKept,
  keepDatedValues,
  readDatedColumnIds,
} from "./dated-column-values.ts";
import { recordHiringChanges } from "./hire-fields.ts";
import {
  refuseRemovingHiresPeople,
  refuseUnmarkingHireManagers,
} from "./hire-checks.ts";
import {
  approveHiresIn,
  checkHiresAsked,
  rejectHiresIn,
} from "./hire-approvals.ts";
import {
  discardPrivateOfGone,
  publishedDraftsOf,
  readPrivateBefore,
} from "./private-gone.ts";
import { dropRepeatedPlans, keepDatedDetails } from "./dated-values.ts";
import { keepTeamsUpToDate } from "./feature-team-scheduled.ts";
import { keepOverApproved } from "./private-approved.ts";

const noDraft = "One of these people has no draft; refresh to see the latest";

// Checks the actor may approve or reject the drafts of people asked for, and reads them, with the
// people as they are live. A draft the actor is not shown, since it changes only what they may not
// see, is answered as one that does not exist, so asking reveals nothing; one they see only part of
// is refused. Values in columns drafted to be added are judged by those columns' tiers, so this is
// checked before the drafts the people use are read or approved.
async function seenAsked(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  today: string,
) {
  requirePermission(actor, "people:view");
  const columns = await columnsWithAdded(transaction, undefined, true);
  const found = await readPersonDrafts(transaction, ids);
  if (found.size !== ids.length) throw new NotFoundError(noDraft);
  const live = await readLive(transaction, columns, {
    ids,
    lock: true,
    asOf: today,
  });
  // Those who do not see start and end dates see only people current today, as the live dates say.
  const listed = (id: string, draft: Draft) =>
    seesEmployment(actor) || currentOn(live.get(id) ?? draft.fields, today);
  const shown = await readRecordsShown(
    transaction,
    actor,
    { live, drafts: found },
    "people",
    today,
  );
  for (const [id, draft] of found) {
    const versions = [live.get(id), drafted(live.get(id), draft)];
    const sight = sightOfDraft(
      shown,
      id,
      seesPersonField(actor, columns, versions),
    );
    if (sight === "none" || !listed(id, draft)) {
      throw new NotFoundError(noDraft);
    }
    if (sight === "part") throw new ForbiddenError(unseenDraft);
  }
  return { columns, found, live };
}

type Seen = Awaited<ReturnType<typeof seenAsked>>;

const sameIds = (first: readonly string[], second: readonly string[]) =>
  first.length === second.length && first.every((id) => second.includes(id));

// The drafts of people asked for, checked as above, or as already checked when nothing approved since
// could change them, with the live columns, which by now include those drafted to be added that the
// people use, approved with them.
async function readAsked(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  today: string,
  checked: Seen | undefined,
) {
  const { found, live } =
    checked ?? (await seenAsked(transaction, actor, ids, today));
  return { columns: await readColumns(transaction, true), found, live };
}

const detailColumns = (id: string, person: Recorded) => ({
  id,
  preferredName: String(person.preferredName),
  employeeId: String(person.employeeId),
  startDate: (person.startDate as string | null | undefined) ?? null,
  endDate: (person.endDate as string | null | undefined) ?? null,
  stateId: (person.stateId as string | null | undefined) ?? null,
});

// The values a person is to have in each column a draft sets, by column, as recorded.
function valuesSet(draft: Draft, person: Recorded): [string, unknown][] {
  const fields =
    draft.action === "created"
      ? Object.keys(person)
      : Object.keys(draft.fields);
  // A value's day alone, as taking back a plan leaves, is still a change of the value.
  const valueFields = new Set(fields.map(detailOfField));
  return [...valueFields].flatMap((field): [string, unknown][] => {
    const fieldId = fieldOfValue(field);
    // The field is the person's own.
    // eslint-disable-next-line security/detect-object-injection
    return fieldId === null ? [] : [[fieldId, person[field]]];
  });
}

// The day a drafted detail takes effect from, when the draft gives one.
const datedDay = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const detailNames = new Set([
  "preferredName",
  "employeeId",
  "startDate",
  "endDate",
  "stateId",
]);

// Makes the live people as their drafts make them, in as few statements as PostgreSQL allows:
// people added together, removed together, and their columns' values replaced together. Each
// person whose details change is updated on their own.
async function apply(
  transaction: Transaction,
  approver: Actor,
  wanted: ReadonlyMap<string, { draft: Draft; person: Recorded | undefined }>,
  { live, today }: { live: ReadonlyMap<string, Recorded>; today: string },
): Promise<void> {
  const added: PersonAdded[] = [];
  // Each detail that changes over time, by the day it takes effect from.
  const changed = new Map<string, DatedDetails[]>();
  const keep = (day: string, details: DatedDetails) => {
    changed.set(day, [...(changed.get(day) ?? []), details]);
  };
  const removed: string[] = [];
  const replaced: { personId: string; fieldId: string }[] = [];
  const chosen: ReturnType<typeof valueRows> = [];
  // Each value of a column that changes over time, by the day it takes effect from: none for
  // someone added, whose values hold from the start.
  const datedKept = new Map<string | null, ColumnValueKept[]>();
  const dated = await readDatedColumnIds(
    transaction,
    [...wanted.values()].flatMap(({ draft, person }) =>
      person === undefined
        ? []
        : valuesSet(draft, person).map(([fieldId]) => fieldId),
    ),
  );
  for (const [id, { draft, person }] of wanted) {
    if (person === undefined) {
      removed.push(id);
      continue;
    }
    if (draft.action === "created") {
      added.push({
        ...detailColumns(id, person),
        positionId: String(person.positionId),
        isManager: person.isManager === true,
      });
    } else {
      if (Object.keys(draft.fields).some((field) => detailNames.has(field))) {
        const { preferredName, employeeId, startDate, endDate, stateId } =
          detailColumns(id, person);
        await transaction
          .update(people)
          .set({ preferredName, employeeId, startDate, endDate, stateId })
          .where(eq(people.id, id));
      }
      // A detail kept as it is gives no new value, so its history shows no change, unless it's dated
      // from another day, as setting the value in force the day before takes a plan back.
      const was = live.get(id);
      const positionId = String(person.positionId);
      const isManager = person.isManager === true;
      const positionFrom = datedDay(person.positionFrom);
      const isManagerFrom = datedDay(person.isManagerFrom);
      if (positionFrom !== undefined || positionId !== was?.positionId) {
        keep(positionFrom ?? today, { personId: id, positionId });
      }
      if (
        isManagerFrom !== undefined ||
        isManager !== (was?.isManager === true)
      ) {
        keep(isManagerFrom ?? today, { personId: id, isManager });
      }
    }
    for (const [fieldId, value] of valuesSet(draft, person)) {
      if (dated.has(fieldId)) {
        const from =
          draft.action === "created"
            ? null
            : (datedDay(person[valueDayField(fieldId)]) ?? today);
        datedKept.set(from, [
          ...(datedKept.get(from) ?? []),
          { personId: id, fieldId, value },
        ]);
        continue;
      }
      replaced.push({ personId: id, fieldId });
      chosen.push(...valueRows(id, fieldId, value, "person"));
    }
  }
  await removePrivateLinksTo(
    transaction,
    removed.map((id) => ({ type: "person", id })),
  );
  for (const chunk of inChunks(removed)) {
    await transaction.delete(people).where(inArray(people.id, chunk));
  }
  for (const chunk of inChunks(added)) {
    await insertPeople(transaction, chunk);
  }
  for (const [day, details] of changed) {
    await keepDatedDetails(transaction, details, day);
  }
  for (const [from, kept] of datedKept) {
    await keepDatedValues(transaction, kept, from);
  }
  await dropRepeatedPlans(
    transaction,
    [
      ...new Set(
        [...changed.values(), ...datedKept.values()]
          .flat()
          .map(({ personId }) => personId),
      ),
    ],
    today,
  );
  for (const chunk of inChunks(replaced)) {
    await transaction
      .delete(fieldValues)
      .where(
        or(
          ...chunk.map(({ personId, fieldId }) =>
            and(
              eq(fieldValues.personId, personId),
              eq(fieldValues.fieldId, fieldId),
            ),
          ),
        ),
      );
  }
  await insertValues(transaction, chosen);
}

async function approvePeopleIn(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  today: string,
  checked: Seen | undefined,
): Promise<Change[]> {
  const { columns, found, live } = await readAsked(
    transaction,
    actor,
    ids,
    today,
    checked,
  );
  const made: Change[] = [];
  const wanted = new Map<
    string,
    { draft: Draft; person: Recorded | undefined }
  >();
  refuseRejected(found.values());
  for (const id of ids) {
    const draft = found.get(id) as Draft;
    const person = drafted(live.get(id), draft);
    wanted.set(id, { draft, person });
    made.push(
      ...personChanges(columns, id, draft.action, live.get(id), person),
    );
  }
  // The choices the people will have, so each can be checked against its column's list.
  const chosen = [...wanted.values()].flatMap(({ person }) =>
    Object.entries(person ?? {}).flatMap(([field, value]) =>
      fieldOfValue(field) !== null && Array.isArray(value)
        ? value.map(String)
        : [],
    ),
  );
  const listOf = new Map(
    (await inListOrder(transaction, chosen)).map(({ id, listId }) => [
      id,
      listId,
    ]),
  );
  // A required column is required only of a draft whose author sees it.
  const authors = await readDraftAuthors(transaction, "person", ids);
  for (const [id, { person }] of wanted) {
    // The classes are the organization's, so the same for the author as for the approver.
    const author = {
      ...(authors.get(id) as Pick<Actor, "permissions">),
      dataClasses: actor.dataClasses,
    };
    if (
      person !== undefined &&
      !fitsColumns(columns, listOf, person, requiredOf(author, columns))
    ) {
      throw new ConflictError(
        `The draft of ${String(person.preferredName)} no longer fits the columns; change it, then approve it`,
      );
    }
  }
  const removed = ids.filter(
    (id) => live.has(id) && wanted.get(id)?.person === undefined,
  );
  await refuseRemovingManagers(transaction, removed, undefined);
  await refuseRemovingHiresPeople(transaction, removed, undefined);
  await refuseRemovingNamed(transaction, "person", removed, actor);
  await refuseRemovingOnTeams(
    transaction,
    removed,
    onTeamsRefusals.person,
    undefined,
  );
  made.push(...(await removeAllocationsOf(transaction, "personId", removed)));
  await apply(transaction, actor, wanted, { live, today });
  await applyReporting(transaction, wanted, today);
  const unmarked = ids.filter(
    (id) =>
      live.get(id)?.isManager === true &&
      wanted.get(id)?.person !== undefined &&
      wanted.get(id)?.person?.isManager !== true,
  );
  await refuseUnmarkingManagers(transaction, unmarked, today, {
    drafted: false,
    editor: undefined,
  });
  await refuseUnmarkingHireManagers(transaction, unmarked, {
    drafted: false,
    editor: undefined,
  });
  for (const chunk of inChunks([...ids])) {
    await transaction
      .delete(drafts)
      .where(
        and(eq(drafts.recordType, "person"), inArray(drafts.recordId, chunk)),
      );
  }
  return made;
}

const allocationIds = (asked: DraftsRequest): string[] =>
  asked.records.flatMap(({ type, id }) => (type === "allocation" ? [id] : []));

// Checks the actor may approve or reject the drafts asked for, after every other change to drafts.
async function deciding(
  transaction: Transaction,
  actor: Actor,
  asked: DraftsRequest,
  asking: Asking,
): Promise<void> {
  refuseBeyondRole(
    actor,
    (await readDecided(transaction, draftKeysOf(asked))).values(),
    asking,
  );
  // A list's values are people's details, so deciding one needs sight of people, and of its class,
  // which approving and rejecting lists check.
  if (asksForLists(asked)) requirePermission(actor, "people:view");
  // A column's values are people's details too, whichever table it is on.
  if (asksForColumns(asked)) requirePermission(actor, "people:view");
  // Planned hires are seen beside the people who manage and fill them.
  if (asked.plannedHires.length > 0) requirePermission(actor, "people:view");
  // Feature teams' drafts are details of people, so are seen with people.
  if (asked.featureTeams.length > 0) {
    requirePermission(actor, "feature-teams:view");
    requirePermission(actor, "people:view");
  }
  // The plan's records are each seen with the permissions their kind is read with, such as release
  // streams with the plan or planning configuration.
  for (const type of new Set(asked.records.map((record) => record.type))) {
    requireAnyPermission(actor, kindOf(type).readWith);
  }
  await lockDrafts(transaction);
}

// Approves the drafts asked for, with the drafts they use, of any kind, and the rest of any fill they
// belong to, applying them all to the live records, and returns the change set that applied them.
// The plan's records come first, then lists and choices, then columns, which may draw on them, then
// the records' values in those columns, then people, who may be given both, then planned hires,
// whose managers and fillers are people.
export async function approveDrafts(
  database: Database,
  actor: Actor,
  requested: DraftsRequest,
  asOf?: string,
): Promise<string | null> {
  const today = asOf ?? (await readToday(database));
  try {
    return await database.transaction(async (transaction) => {
      await deciding(transaction, actor, requested, "approve");
      const waiting = await draftKeys(transaction);
      // Who decides each waiting draft is read before any is approved, since an approved column or
      // list goes live and no longer says which table it was drafted for.
      const deciders = await readDecided(transaction, [...waiting]);
      const seen =
        requested.people.length > 0
          ? await seenAsked(transaction, actor, requested.people, today)
          : undefined;
      // The plan's records, read once for every step that needs them before any is written.
      const readPlan = readOnce(() => readRecordsState(transaction));
      await checkHiresAsked(transaction, actor, requested.plannedHires);
      await checkTeamsAsked(transaction, actor, requested.featureTeams, today);
      await checkAllocationsAsked(
        transaction,
        actor,
        allocationIds(requested),
        today,
        "approve",
      );
      await checkRecordsAsked(
        transaction,
        actor,
        requested.records,
        today,
        "approve",
        readPlan,
      );
      const chosen = await withFills(transaction, actor, requested, today);
      const asked = await withUsedAcross(transaction, chosen, readPlan);
      await refuseTakenAlongBeyondRole(
        transaction,
        actor,
        chosen,
        asked,
        deciders,
      );
      // Read before approving, so a record an approval removes can be taken back from everyone's
      // private changes to it as they were.
      const privateBefore = await readPrivateBefore(
        transaction,
        await publishedDraftsOf(
          transaction,
          "deleted",
          draftKeysOf(asked).map((key) => {
            const { kind, id } = draftKeyParts(key);
            return { recordType: kind, recordId: id };
          }),
        ),
      );
      await keepTeamsUpToDate(transaction);
      const { made, values: unwritten } = await approveRecordDrafts(
        transaction,
        actor,
        asked.records,
        readPlan,
      );
      let values = unwritten;
      if (asksForLists(asked)) {
        made.push(...(await approveListDrafts(transaction, actor, asked)));
        values = await insertLiveValues(transaction, values);
      }
      if (asksForColumns(asked)) {
        made.push(...(await approveColumnDrafts(transaction, actor, asked)));
      }
      await insertValues(transaction, values.flat());
      if (asked.people.length > 0) {
        // Approving lists or columns changes the columns and choices people are read with, and fills
        // may add people.
        const peopleAsChecked =
          !asksForLists(asked) &&
          !asksForColumns(asked) &&
          sameIds(asked.people, requested.people);
        made.push(
          ...(await approvePeopleIn(
            transaction,
            actor,
            asked.people,
            today,
            peopleAsChecked ? seen : undefined,
          )),
        );
      }
      // A fill waits on drafts of its hire's teams, so those approved with it are approved first.
      const beforeFills = await teamsBeforeFills(transaction, asked, today);
      made.push(
        ...(await approveTeamsIn(transaction, actor, beforeFills, today)),
      );
      made.push(
        ...(await approveHiresIn(
          transaction,
          actor,
          asked.plannedHires,
          today,
        )),
      );
      made.push(
        ...(await approveTeamsIn(
          transaction,
          actor,
          asked.featureTeams.filter((id) => !beforeFills.includes(id)),
          today,
        )),
      );
      await dropPastLinksTo(transaction, made, today);
      await refuseLinkedRemovals(transaction, made, actor);
      const left = await draftKeys(transaction);
      const decided = new Set([...waiting].filter((key) => !left.has(key)));
      // The drafts approved with those asked for may belong to other areas.
      refuseBeyondRole(
        actor,
        [...deciders].filter(([key]) => decided.has(key)).map(([, one]) => one),
        "approve",
      );
      await refuseOwnDrafts(transaction, actor, [...decided]);
      await recordSensitiveChanges(transaction, actor.user.id, made);
      await recordHiringChanges(transaction, actor.user.id, made);
      await recordTeamDayChanges(transaction, actor.user.id, made);
      const approval = await recordChanges(
        transaction,
        actor,
        made,
        "approval",
      );
      await keepOverApproved(transaction, made);
      // An approval that removes a record leaves everyone's private changes to it nothing to change,
      // withdrawn after it, so each maker's history reads the removal, then the withdrawal.
      await discardPrivateOfGone(transaction, actor.dataClasses, privateBefore);
      return approval;
    });
  } catch (error) {
    // A choice deleted, or an Employee ID or name taken, since the draft was saved, or a choice
    // still in use.
    if (
      [
        databaseCodes.uniqueViolation,
        databaseCodes.foreignKeyViolation,
        databaseCodes.restrictViolation,
        databaseCodes.checkViolation,
      ].some((code) => hasDatabaseCode(error, code))
    ) {
      throw new ConflictError(
        "A draft no longer fits the data; refresh, change it, then approve it",
      );
    }
    throw error;
  }
}

// Rejects the drafts asked for, and the rest of any fill they belong to, with a reason, and returns
// the change set that recorded it: one for the drafts given back to their makers, which starts
// again who made them, else one for those rejected where they stand.
export async function rejectDrafts(
  database: Database,
  actor: Actor,
  requested: DraftsRequest,
  reason: string,
  asOf?: string,
): Promise<string | null> {
  const today = asOf ?? (await readToday(database));
  return database.transaction(async (transaction) => {
    await deciding(transaction, actor, requested, "reject");
    // Dated before what each maker gets back, so starting again who made a draft comes first.
    const {
      rows: [decided],
    } = await transaction.execute<{ at: string }>(
      sql`SELECT clock_timestamp()::text AS at`,
    );
    const madeAt = sql`${String(decided?.at)}::timestamptz`;
    // A fill is rejected whole, so every area its drafts belong to must be one the actor approves.
    const asked = await withFills(transaction, actor, requested, today);
    refuseBeyondRole(
      actor,
      (await readDecided(transaction, draftKeysOf(asked))).values(),
      "reject",
    );
    const seen =
      asked.people.length > 0
        ? await seenAsked(transaction, actor, asked.people, today)
        : undefined;
    await checkAllocationsAsked(
      transaction,
      actor,
      allocationIds(asked),
      today,
      "reject",
    );
    // Nothing is written before the records' drafts are rejected, so one read serves every step.
    const readPlan = readOnce(() => readRecordsState(transaction));
    await checkRecordsAsked(
      transaction,
      actor,
      asked.records,
      today,
      "reject",
      readPlan,
    );
    await refuseUsedAcross(transaction, asked, readPlan);
    // Read before rejecting, so a record whose addition goes back to its maker is taken back from
    // everyone else's private changes to it as they were.
    const privateBefore = await readPrivateBefore(
      transaction,
      await publishedDraftsOf(
        transaction,
        "created",
        draftKeysOf(asked).map((key) => {
          const { kind, id } = draftKeyParts(key);
          return { recordType: kind, recordId: id };
        }),
      ),
    );
    const made = await rejectRecordDrafts(
      transaction,
      actor,
      asked.records,
      reason,
      readPlan,
    );
    // Columns first: a column's check reads the drafts of the lists it draws on, which rejecting
    // gives back to their makers.
    if (asksForColumns(asked)) {
      made.push(
        ...(await rejectColumnDrafts(transaction, actor, asked, reason)),
      );
    }
    if (asksForLists(asked)) {
      made.push(...(await rejectListDrafts(transaction, actor, asked, reason)));
    }
    if (seen !== undefined) {
      made.push(
        ...(await rejectPeopleIn(
          transaction,
          actor,
          asked.people,
          seen,
          reason,
        )),
      );
    }
    made.push(
      ...(await rejectHiresIn(transaction, actor, asked.plannedHires, reason)),
      ...(await rejectTeamsIn(
        transaction,
        actor,
        asked.featureTeams,
        reason,
        today,
      )),
    );
    await recordHiringChanges(transaction, actor.user.id, made);
    const left = await draftKeys(transaction, made);
    const stands = (change: Change) =>
      left.has(draftKey(change.recordType, change.recordId));
    const inPlace = made.filter(stands);
    const givenBack = made.filter((change) => !stands(change));
    const rejected =
      inPlace.length > 0
        ? await recordChanges(
            transaction,
            actor,
            inPlace,
            "rejection",
            undefined,
            madeAt,
          )
        : null;
    const gaveBack =
      givenBack.length > 0
        ? await recordChanges(
            transaction,
            actor,
            givenBack,
            "giving-back",
            undefined,
            madeAt,
          )
        : null;
    await discardPrivateOfGone(transaction, actor.dataClasses, privateBefore);
    return gaveBack ?? rejected;
  });
}

// The rejections of the drafts of people asked for, each recorded at its draft's tier, judged with
// the columns drafted to be added as they were seen before any draft was given back.
async function rejectPeopleIn(
  transaction: Transaction,
  actor: Actor,
  ids: readonly string[],
  { columns, found, live }: Seen,
  reason: string,
): Promise<Change[]> {
  const made: Change[] = [];
  for (const id of ids) {
    const draft = found.get(id) as Draft;
    const before = live.get(id);
    made.push(
      ...rejectionChange(
        "person",
        id,
        draft,
        reason,
        draftTier(draftTiers(columns, before, draft), before, draft),
      ),
    );
  }
  await rejectedIn(transaction, actor, "person", ids, reason, (id) =>
    live.get(id),
  );
  return made;
}
