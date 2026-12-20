// SPDX-License-Identifier: Apache-2.0

// The planning fields features and activities share, the values the plan's records hold in added
// columns, and the status every record of the plan with one is given, as requests make them. Part of
// the data access layer.

import type {
  ActivityRequest,
  BuiltInList,
  FeatureRequest,
  Meaning,
  RecordTable,
  RecordType,
  SomeRequestedColumnValues,
} from "@fathom/shared";
import { columnsWithAdded } from "./added-columns.ts";
import { checkBuiltInChoice, firstOfferedOrRefused } from "./built-in-lists.ts";
import type { Reader } from "@fathom/db";
import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";
import {
  checkTeamsForFeatures,
  teamRefusals,
} from "./feature-team-removals.ts";
import { type LinksBefore, peopleAsked } from "./linked-records.ts";
import { hiddenReader } from "./listed-people.ts";
import { keptColour } from "./planning-colours.ts";
import { untoldPeople } from "./named-leavers.ts";
import {
  askedColumnValues,
  askedOfDraft,
  choicesAskedFor,
} from "./person-fields.ts";
import { type RecordsState, stateOf } from "./record-state.ts";
import { keptNote } from "./records.ts";
import { text } from "./reporting.ts";
import type { ColumnInfo } from "./values.ts";

type PlanningRequest = FeatureRequest | ActivityRequest;

// A request naming a record's values in added columns, as each table of the plan takes them.
type ValuesRequest = SomeRequestedColumnValues & {
  values?: Readonly<Record<string, readonly string[]>> | undefined;
};

type StatusList = Extract<
  BuiltInList,
  "proposal-statuses" | "feature-statuses"
>;

// How a record with no status starts: in the first status offered, of a meaning when one is named.
const startingMeaning: Readonly<Record<StatusList, Meaning | undefined>> = {
  "proposal-statuses": undefined,
  "feature-statuses": "possible",
};

// The status a record is given: the one asked for, if it is offered or the record already has it,
// or, for a record added without one, the first status it can start in.
async function statusFor(
  transaction: Transaction,
  list: StatusList,
  asked: string | undefined,
  had: unknown,
): Promise<string> {
  if (asked !== undefined) {
    await checkBuiltInChoice(transaction, list, asked, had);
    return asked;
  }
  if (typeof had === "string") return had;
  // The list is always one of the two above.
  // eslint-disable-next-line security/detect-object-injection
  return firstOfferedOrRefused(transaction, list, startingMeaning[list]);
}

// Answers each read once per key, however often it is asked for. A rejected read refuses the whole
// batch, so it is kept as any other.
export function readOnce<Asked extends unknown[], Value>(
  read: (...asked: Asked) => Promise<Value>,
): (...asked: Asked) => Promise<Value> {
  const answers = new Map<string, Promise<Value>>();
  return (...asked) => {
    const key = JSON.stringify(asked);
    const known = answers.get(key);
    if (known !== undefined) return known;
    const answer = read(...asked);
    answers.set(key, answer);
    return answer;
  };
}

// Each built-in choice a batch of records asks for, read once however many of them ask for it.
const choiceReads = (transaction: Transaction) => ({
  status: readOnce(
    (list: StatusList, asked: string | undefined, had: unknown) =>
      statusFor(transaction, list, asked, had),
  ),
  optional: readOnce((list: BuiltInList, asked: string | null, had: unknown) =>
    optionalChoice(transaction, list, asked, had),
  ),
});

// A choice of a built-in list a record need not have: none, or one offered or the record already has.
async function optionalChoice(
  transaction: Transaction,
  list: BuiltInList,
  asked: string | null,
  had: unknown,
): Promise<string | null> {
  if (asked !== null) await checkBuiltInChoice(transaction, list, asked, had);
  return asked;
}

// What the values requests give records of a table of the plan are checked against, read once for
// all of them: the table's columns, live or drafted to be added as the editor sees them, and the
// choices the requests name, worked out from the columns, with the transaction that checks the
// records they link to, the editor, who may link only to tables they see, and the built-in choices
// the records name.
export async function columnReadsFor(
  transaction: Transaction,
  editor: Actor,
  table: RecordTable,
  requestsOf: (columns: readonly ColumnInfo[]) => readonly ValuesRequest[],
) {
  const reader: Reader = transaction;
  const columns = await columnsWithAdded(
    transaction,
    editor.user.id,
    true,
    table,
  );
  const requests = requestsOf(columns);
  const hidden = hiddenReader(transaction, editor, table);
  const asked = peopleAsked(columns, requests);
  await hidden.among(asked);
  const links: LinksBefore = {
    hidden,
    untold: await untoldPeople(transaction, editor, asked),
  };
  return {
    reader,
    editor,
    columns,
    known: await choicesAskedFor(transaction, editor.user.id, requests),
    links,
    choices: choiceReads(transaction),
    // Refuses a feature team that can't be chosen, each read once however many records name it.
    team: readOnce((teamId: string | null) =>
      checkTeamsForFeatures(transaction, [teamId], editor.user.id),
    ),
  };
}

// The same for the requests given.
export const columnReads = (
  transaction: Transaction,
  editor: Actor,
  table: RecordTable,
  requests: readonly ValuesRequest[],
) => columnReadsFor(transaction, editor, table, () => requests);

export type ColumnReads = Awaited<ReturnType<typeof columnReads>>;

// The same for a request changing a record, whose links may stand in place of someone the editor
// doesn't see, and whose live files it may keep.
export const readsChanging = (
  reads: ColumnReads,
  state: RecordsState,
  type: RecordType,
  id: string,
): ColumnReads => ({
  ...reads,
  links: {
    ...reads.links,
    record: { kind: type, id, live: stateOf(state, type).live.get(id) },
  },
});

// A record's values in its table's added columns, as a request makes them, from the version shown,
// if any. Those a request names replace those it has, each checked against its column, and every
// required column must then hold one.
export const columnValuesAsked = (
  { reader, editor, columns, known, links }: ColumnReads,
  request: ValuesRequest,
  current: Recorded | undefined,
  before: Recorded | undefined,
): Promise<Recorded> =>
  askedColumnValues(
    reader,
    editor,
    columns,
    known,
    request,
    current,
    before,
    links,
  );

// What the features or activities a request makes are checked against, read once for all of them:
// their feature teams, each refused only for the records that name it, and what their values are
// checked against.
export async function planningReads(
  transaction: Transaction,
  editor: Actor,
  table: "features" | "activities",
  requests: readonly (ValuesRequest & Pick<PlanningRequest, "featureTeamId">)[],
): Promise<ColumnReads> {
  const refusals = await teamRefusals(
    transaction,
    requests.map(({ featureTeamId }) => featureTeamId),
    editor.user.id,
  );
  return {
    ...(await columnReads(transaction, editor, table, requests)),
    team: (teamId: string | null) => {
      const refused = teamId === null ? undefined : refusals.get(teamId);
      return refused === undefined
        ? Promise.resolve()
        : Promise.reject(refused);
    },
  };
}

// A feature's or an activity's planning fields and column values, as a request makes them, from
// the version shown, if any.
export async function planningRecord(
  reads: ColumnReads,
  request: PlanningRequest,
  current?: Recorded,
): Promise<Recorded> {
  return {
    ...(await columnValuesAsked(reads, request, current, current)),
    name: request.name,
    ...(await planningChoices(reads, request, current)),
    neededBy: request.neededBy,
    estimateHours: request.estimateHours,
    featureTeamId: request.featureTeamId,
    description: request.description,
    note: keptNote(request.note),
    ...keptColour(request.colour, current),
  };
}

// A feature's or an activity's built-in choices, as asked: each offered, or the one it had; a
// status not asked for is the one it had, or the first it can start in.
async function planningChoices(
  { choices }: ColumnReads,
  asked: {
    statusId?: string | undefined;
    priorityId: string | null;
    sizeId: string | null;
    riskId: string | null;
  },
  had: Recorded | undefined,
) {
  return {
    statusId: await choices.status(
      "feature-statuses",
      asked.statusId,
      had?.statusId,
    ),
    priorityId: await choices.optional(
      "feature-priorities",
      asked.priorityId,
      had?.priorityId,
    ),
    sizeId: await choices.optional("feature-sizes", asked.sizeId, had?.sizeId),
    riskId: await choices.optional("feature-risks", asked.riskId, had?.riskId),
  };
}

// Refuses a record of a table of the plan's values in its added columns as a change makes them,
// against the record before it, as columnValuesAsked refuses a request's.
export async function checkPlanColumns(
  reads: ColumnReads,
  after: Recorded,
  before: Recorded | undefined,
): Promise<void> {
  await columnValuesAsked(
    reads,
    askedOfDraft(reads.columns, after, before),
    after,
    before,
  );
}

// Refuses a feature or an activity as a change makes it, against the record before it, as
// planningReads and planningRecord refuse a request: its feature team, built-in choices and values.
export async function checkPlanningDraft(
  reads: ColumnReads,
  after: Recorded,
  before: Recorded | undefined,
): Promise<void> {
  await reads.team(text(after.featureTeamId));
  await planningChoices(
    reads,
    {
      statusId: String(after.statusId),
      priorityId: text(after.priorityId),
      sizeId: text(after.sizeId),
      riskId: text(after.riskId),
    },
    before,
  );
  await checkPlanColumns(reads, after, before);
}
