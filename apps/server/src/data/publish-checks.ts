// SPDX-License-Identifier: Apache-2.0

// The checks publishing private changes makes: each change is checked by the rules a fresh change of
// its kind goes through, against the data as it is now. Part of the data access layer.

import {
  capitalized,
  type DraftKind,
  type RecordTable,
  tableRecordKinds,
  type RecordType,
} from "@fathom/shared";
import { type Actor } from "../access.ts";
import { ConflictError, RequestError } from "../errors.ts";
import { checkColumnDraft } from "./column-checks.ts";
import { allocationFor, checkAllocationDraft } from "./allocations.ts";
import { refuseFillingInAllocationDrafts } from "./allocation-moves.ts";
import { type Transaction } from "./changes.ts";
import {
  type Draft,
  drafted,
  type Recorded,
  wantsNoDraft,
  draftBetween,
  same,
} from "./draft-records.ts";
import { columnsWithAdded } from "./added-columns.ts";
import { checkPersonChange, checkPersonRemoval } from "./person-checks.ts";
import {
  checkHireChange,
  checkHireRemoval,
  refuseUnfillable,
  refuseFiller,
  fillerGone,
} from "./hire-draft-checks.ts";
import { refuseFeatureFieldChanges } from "./feature-field-editors.ts";
import {
  checkChoiceDraft,
  checkListDraft,
  checkOrderDraft,
  type ListDraft,
} from "./list-checks.ts";
import {
  checkPlanColumns,
  checkPlanningDraft,
  columnReadsFor,
  type ColumnReads,
} from "./planning-records.ts";
import {
  readsChange,
  type Row,
  subjectOf,
  type Versions,
  idsOf,
} from "./private-versions.ts";
import { checkOwnedDraft, checkProposalDraft } from "./projects.ts";
import { askedOfDraft, checkDraftValues } from "./person-fields.ts";
import { refuseChangingFill, refuseChangingFilled } from "./hire-checks.ts";
import { MisfitError } from "./misfit-error.ts";
import { recordMisfit } from "./record-drafting.ts";
import { stateOf, versionOf } from "./record-state.ts";
import { readToday } from "./settings.ts";
import { type TableColumns } from "./values.ts";
import { isRecordType, recordKinds, refuseRemovingNamed } from "./records.ts";
import { checkTeamDraft } from "./feature-team-checks.ts";
import { draftingRefusals } from "./feature-team-rules.ts";
import { refuseFillingInTeamDrafts } from "./feature-team-fills.ts";
import { linkedPeopleOf } from "./column-types.ts";
import { linkingTableOf } from "./linked-people.ts";
import { type HiddenReader, hiddenReader } from "./listed-people.ts";
import { readLive } from "./people-reads.ts";
import { datedDayFieldsIn, refuseDraftedDays } from "./dated-changes.ts";
import { currentDaysOf } from "./dated-values.ts";
import { text } from "./reporting.ts";

interface Checking {
  transaction: Transaction;
  actor: Actor;
  versions: Versions;
  // The People table's columns, which planned hires share, as the user sees them, read once.
  peopleColumns: () => Promise<TableColumns>;
  // Who People hides from the user's role.
  hidden: HiddenReader;
  // The planned hires whose fill the changes being published change.
  fills: string[];
  // Today, read once, when a check first needs it.
  today: () => Promise<string>;
  // The day each detail in force today began, for every person published, read once.
  currentDays: () => Promise<Map<string, Map<string, string | null>>>;
  // What a table of the plan's records are checked against, read once for each table, for all the
  // records of it published.
  readsOf: (table: RecordTable) => Promise<ColumnReads>;
}

// A refusal with no reason a fresh change gets. Its words are never shown: only its kind is read.
class NoLongerFits extends ConflictError {
  constructor() {
    super("No longer fits the data");
  }
}

// A record of the plan as the user's draft makes it, or undefined for its removal, against the
// record as everyone else has it.
interface RecordDraft {
  checking: Checking;
  id: string;
  after: Recorded | undefined;
  before: Recorded | undefined;
}

// A kind of record's own rules beyond those across records.
type RecordCheck = (draft: RecordDraft) => Promise<void>;

const noCheck: RecordCheck = () => Promise.resolve();

// A record's own rules where it is kept, not removed.
const whenKept =
  (
    check: (draft: RecordDraft & { after: Recorded }) => Promise<void>,
  ): RecordCheck =>
  ({ after, ...draft }) =>
    after === undefined ? Promise.resolve() : check({ ...draft, after });

const planningCheck = (table: "features" | "activities") =>
  whenKept(async ({ checking, after, before }) => {
    await checkPlanningDraft(await checking.readsOf(table), after, before);
  });

// A record whose only rules are its table's added columns'.
const columnsCheck = (table: RecordTable) =>
  whenKept(async ({ checking, after, before }) =>
    checkPlanColumns(await checking.readsOf(table), after, before),
  );

// Each kind of the plan's records, by its own rules; every kind must be listed, which the compiler
// checks.
const recordChecks: Record<RecordType, RecordCheck> = {
  "release-stream": columnsCheck("schedules"),
  "cycle-pattern": noCheck,
  release: columnsCheck("releases"),
  feature: async (draft) => {
    refuseFeatureFieldChanges(
      draft.checking.actor,
      draft.before,
      draft.after,
      "feature",
    );
    await planningCheck("features")(draft);
  },
  customer: columnsCheck("customers"),
  proposal: whenKept(async ({ checking, after, before }) =>
    checkProposalDraft(
      checking.transaction,
      await checking.readsOf("proposals"),
      after,
      before,
      await checking.today(),
    ),
  ),
  project: whenKept(async ({ checking, after, before }) =>
    checkOwnedDraft(
      checking.transaction,
      await checking.readsOf("projects"),
      after,
      before,
      await checking.today(),
    ),
  ),
  milestone: columnsCheck("milestones"),
  activity: async (draft) => {
    refuseFeatureFieldChanges(
      draft.checking.actor,
      draft.before,
      draft.after,
      "activity",
    );
    await planningCheck("activities")(draft);
  },
  allocation: whenKept(async ({ checking, after, before }) => {
    const { mine, theirs } = checking.versions.records;
    await checkAllocationDraft(
      checking.transaction,
      mine,
      after,
      before,
      await checking.today(),
    );
    // Someone else has allocated them to the same work since.
    if (before === undefined && allocationFor(theirs, after) !== undefined) {
      throw new NoLongerFits();
    }
  }),
  "planning-settings": noCheck,
};

// A record of the plan as the user's draft makes it: the rules across records, as the role acting
// sees them, then its kind's own.
async function checkRecord(
  checking: Checking,
  row: Row & { recordType: RecordType },
): Promise<void> {
  if (wantsNoDraft(row)) return;
  const { recordType: type, recordId: id } = row;
  const { mine, theirs } = checking.versions.records;
  const misfit = recordMisfit(mine, type, id, checking.actor);
  if (misfit !== undefined) throw misfit;
  // The type is one of the plan's record types, narrowed above.
  // eslint-disable-next-line security/detect-object-injection
  await recordChecks[type]({
    checking,
    id,
    after: versionOf(mine, type, id),
    // Where someone else's published draft removes the record, a change kept over that removal
    // changes the live record.
    before: versionOf(theirs, type, id) ?? stateOf(theirs, type).live.get(id),
  });
}

// A record kept outside the plan's records as it is live, as the user's draft makes it, and as it
// was before the change: as everyone else has it, or as it is live where someone else's published
// draft removes it, since a change kept over that removal changes the live record. Nothing before
// it is a record only the user adds.
function versionsOf(
  store: {
    live: ReadonlyMap<string, Recorded>;
    mine: ReadonlyMap<string, Draft>;
    theirs: ReadonlyMap<string, Draft>;
  },
  id: string,
) {
  const live = store.live.get(id);
  return {
    live,
    after: drafted(live, store.mine.get(id)),
    before: drafted(live, store.theirs.get(id)) ?? live,
  };
}

// The fields of a private change that started from their value now, so its maker saw what they
// replace.
const replacing = (row: Row, before: Recorded) => {
  const now = new Map(Object.entries(before));
  return Object.entries(row.startedFrom).flatMap(([field, started]) =>
    same(started, now.get(field)) ? [field] : [],
  );
};

// The fields a private change makes differ from the record before it, but those whose drafted value
// its maker saw, which drafting judged then. A value still as it is live says nothing of whether a
// fill came since.
const fieldsChanged = (
  row: Row,
  live: Recorded | undefined,
  before: Recorded,
  after: Recorded,
) => {
  const changed = new Set(
    Object.keys(draftBetween(before, after)?.fields ?? {}),
  );
  const draftedSince = new Set(
    Object.keys(draftBetween(live, before)?.fields ?? {}),
  );
  for (const field of replacing(row, before)) {
    if (draftedSince.has(field)) changed.delete(field);
  }
  return changed;
};

// A person as the user's draft makes them, or their removal, against them as they were before.
// Taking a draft back asks nothing of a person.
async function checkPerson(checking: Checking, row: Row): Promise<void> {
  const { transaction, actor, versions } = checking;
  const id = row.recordId;
  const { live, after, before } = versionsOf(versions.people, id);
  if (after !== undefined && before !== undefined) {
    // A fill everyone else sees, unless the user's own changes end it.
    await refuseChangingFilled(
      transaction,
      id,
      fieldsChanged(row, live, before, after),
      actor.user.id,
      true,
    );
  }
  if (wantsNoDraft(row)) return;
  const columns = await checking.peopleColumns();
  if (after === undefined) {
    // A removal is of someone live, since removing someone only drafted takes the draft back.
    await checkPersonRemoval(
      transaction,
      actor,
      columns,
      id,
      live,
      before as Recorded,
    );
    return;
  }
  // Someone a fill adds has the values of the hire they fill, retired choices and all.
  const had =
    before ??
    [...versions.hires.mine.keys()]
      .map((hireId) => versionsOf(versions.hires, hireId).after)
      .find((hire) => hire?.filledBy === id);
  await checkDraftValues(
    transaction,
    actor,
    columns,
    after,
    had,
    checking.hidden,
  );
  const today = await checking.today();
  if (before !== undefined && datedDayFieldsIn(after).length > 0) {
    refuseDraftedDays(
      actor,
      before,
      after,
      {
        start: text(after.startDate),
        end: text(after.endDate),
        columns,
        current: (await checking.currentDays()).get(id),
      },
      today,
    );
  }
  await checkPersonChange({
    transaction,
    actor,
    columns,
    id,
    live,
    person: before,
    after,
    today,
  });
}

const changesFill = (row: Row) => Object.hasOwn(row.startedFrom, "filledBy");

// A planned hire as the user's draft makes it, or its removal, against it as it was before, and a
// fill of it. Taking a draft back asks nothing of a hire.
async function checkHire(checking: Checking, row: Row): Promise<void> {
  const { transaction, actor, versions } = checking;
  const { tierOf } = versions.hires;
  const id = row.recordId;
  const { live, after, before } = versionsOf(versions.hires, id);
  // The user's own change of who fills the hire, which its fill's other fields go with.
  const fills = changesFill(row);
  if (after !== undefined && before !== undefined && !fills) {
    await refuseChangingFill(
      transaction,
      actor,
      live,
      before,
      fieldsChanged(row, live, before, after),
    );
  }
  if (wantsNoDraft(row)) return;
  if (after === undefined) {
    // A removal is of a hire live, since removing one only drafted takes the draft back.
    await checkHireRemoval(
      transaction,
      actor,
      tierOf,
      id,
      live,
      before as Recorded,
    );
    return;
  }
  const columns = await checking.peopleColumns();
  await checkDraftValues(
    transaction,
    actor,
    columns,
    after,
    before,
    checking.hidden,
  );
  await checkHireChange({
    transaction,
    actor,
    tierOf,
    id,
    live,
    hire: before,
    after,
  });
  const filler = after.filledBy;
  if (!fills || typeof filler !== "string") return;
  // Whether the hire's state still means Open is checked when it is filled and approved, since a
  // fill's own change of state can't be told here from one made before it. What the user's own change
  // replaces, such as their earlier fill, leaves the hire as it is live, as every hire filled is.
  const started = before as Recorded;
  const { filledBy, managerId } = live as Recorded;
  const own = new Set(replacing(row, started));
  refuseUnfillable(live, {
    ...started,
    ...(own.has("filledBy") ? { filledBy } : {}),
    ...(own.has("managerId") ? { managerId } : {}),
  });
  const today = await checking.today();
  await refuseFillingInAllocationDrafts(
    transaction,
    actor,
    id,
    filler,
    actor.user.id,
  );
  await refuseFillingInTeamDrafts(transaction, id, today, actor.user.id, actor);
  const person = (
    await readLive(transaction, columns, { ids: [filler], asOf: today })
  ).get(filler);
  if (person === undefined) {
    // Someone the fill itself adds isn't live yet.
    if (versions.people.mine.get(filler)?.action !== "created") {
      throw new ConflictError(fillerGone);
    }
  } else {
    // Published fills of the person, but for those the changes being published replace.
    await refuseFiller(transaction, actor, { ...person, id: filler }, today, {
      editor: undefined,
      except: checking.fills,
    });
  }
}

// A feature team as the user's draft makes it, or its removal, against it as it was before.
// Taking a draft back asks nothing of a team.
async function checkTeam(checking: Checking, row: Row): Promise<void> {
  if (wantsNoDraft(row)) return;
  const { transaction, actor, versions } = checking;
  const id = row.recordId;
  const { live, after, before } = versionsOf(versions.teams, id);
  if (after === undefined) {
    await refuseRemovingNamed(transaction, "feature-team", [id], actor);
    return;
  }
  await checkTeamDraft(transaction, actor, id, { live, team: before }, after, {
    today: await checking.today(),
    dayRefusals: draftingRefusals,
  });
}

// A change to a list, a choice or an order, checked with the lists as the user's drafts make them
// and as everyone else has them.
const listCheck =
  (check: (draft: ListDraft) => Promise<void>) =>
  ({ transaction, actor, versions }: Checking, row: Row) =>
    check({
      transaction,
      actor,
      mine: versions.mine.lists,
      theirs: versions.theirs.lists,
      id: row.recordId,
      row,
    });

// Each kind of change kept outside the plan's records, by how it is checked.
const otherChecks: Record<
  Exclude<DraftKind, RecordType>,
  (checking: Checking, row: Row) => Promise<void>
> = {
  list: listCheck(checkListDraft),
  "list-item": listCheck(checkChoiceDraft),
  "choice-order": listCheck(checkOrderDraft),
  field: ({ transaction, actor, versions }, row) =>
    checkColumnDraft(
      transaction,
      actor,
      versions.mine.columns,
      versions.theirs.columns,
      row.recordId,
      row,
    ),
  person: checkPerson,
  "planned-hire": checkHire,
  "feature-team": checkTeam,
};

const otherCheckOf = new Map<
  string,
  (checking: Checking, row: Row) => Promise<void>
>(Object.entries(otherChecks));

// The order changes are checked in, so a change is checked after those it may rely on: lists, their
// choices and order, columns, people, planned hires, feature teams, then the plan's records in the
// order approving adds them.
const kindOrder = [
  ...Object.keys(otherChecks),
  ...recordKinds.map(({ type }) => type),
];

// A kind Fathom no longer has comes first, which is no matter, since nothing checks it.
const placeOf = (row: Row) => kindOrder.indexOf(row.recordType);

// The records of a table of the plan the changes given keep, as the user's drafts make them and as
// everyone else has them.
const draftsOn = (
  versions: Versions,
  rows: readonly Row[],
  table: RecordTable,
): { after: Recorded; before: Recorded | undefined }[] => {
  // The table is always one of the plan's.
  // eslint-disable-next-line security/detect-object-injection
  const kind = tableRecordKinds[table];
  const { mine, theirs } = versions.records;
  return rows
    .filter((row) => row.recordType === kind)
    .flatMap(({ recordId }) => {
      const after = versionOf(mine, kind, recordId);
      return after === undefined
        ? []
        : [{ after, before: versionOf(theirs, kind, recordId) }];
    });
};

// Refuses publishing the changes given while any breaks a rule a fresh change of its kind goes
// through, as the data is now and as the user's role sees it, naming the first that does and why.
// A role that doesn't read a change's kind is told only that it no longer fits, since the reason
// may name records it can't see.
export async function refuseMisfits(
  transaction: Transaction,
  actor: Actor,
  versions: Versions,
  rows: readonly Row[],
): Promise<void> {
  const reads = new Map<RecordTable, Promise<ColumnReads>>();
  let today: Promise<string> | undefined;
  let people: Promise<TableColumns> | undefined;
  let days: Promise<Map<string, Map<string, string | null>>> | undefined;
  const hidden = hiddenReader(transaction, actor, "people");
  await hidden.among(
    rows.flatMap((row) =>
      linkingTableOf(row.recordType) === "people"
        ? Object.values(row.fields).flatMap(linkedPeopleOf)
        : [],
    ),
  );
  const checking: Checking = {
    transaction,
    actor,
    versions,
    hidden,
    fills: idsOf(rows.filter(changesFill), "planned-hire"),
    peopleColumns: () => {
      people ??= columnsWithAdded(transaction, actor.user.id, true);
      return people;
    },
    today: () => {
      today ??= readToday(transaction);
      return today;
    },
    currentDays: () => {
      days ??= checking
        .today()
        .then((day) => currentDaysOf(transaction, idsOf(rows, "person"), day));
      return days;
    },
    readsOf: (table) => {
      const read =
        reads.get(table) ??
        columnReadsFor(transaction, actor, table, (columns) =>
          draftsOn(versions, rows, table).map(({ after, before }) =>
            askedOfDraft(columns, after, before),
          ),
        );
      reads.set(table, read);
      return read;
    },
  };
  const check = (row: Row) => {
    const kind = row.recordType;
    return isRecordType(kind)
      ? checkRecord(checking, { ...row, recordType: kind })
      : otherCheckOf.get(kind)?.(checking, row);
  };
  const ordered = [...rows].sort(
    (first, second) => placeOf(first) - placeOf(second),
  );
  for (const row of ordered) {
    try {
      await check(row);
    } catch (error) {
      if (!(error instanceof RequestError)) throw error;
      const subject = subjectOf(versions, row, actor);
      if (
        readsChange(versions, row, actor) &&
        !(error instanceof NoLongerFits)
      ) {
        const named = capitalized(subject);
        // A reason that names the record already says what it is to.
        throw new ConflictError(
          error.message.startsWith(named)
            ? error.message
            : `${named}: ${error.message}`,
        );
      }
      throw new MisfitError(
        `The change to ${subject} conflicts with changes made since.`,
      );
    }
  }
}
