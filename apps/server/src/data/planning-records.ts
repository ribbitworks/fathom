// SPDX-License-Identifier: Apache-2.0

// The planning fields features and activities share, the values in added columns that they and
// proposals hold, and the status every record of the plan with one is given, as requests make them.
// Part of the data access layer.

import type {
  ActivityRequest,
  BuiltInList,
  FeatureRequest,
  Meaning,
  PlanTable,
  SomeRequestedColumnValues,
} from "@fathom/shared";
import { columnsWithAdded } from "./added-columns.ts";
import { checkBuiltInChoice, firstOfferedOrRefused } from "./built-in-lists.ts";
import type { Reader } from "@fathom/db";
import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import { type Recorded, same } from "./draft-records.ts";
import { checkTeamsForFeatures } from "./feature-team-removals.ts";
import {
  askedColumnValues,
  checkedValues,
  choicesAskedFor,
  refuseUnfilled,
  valuesOf,
} from "./person-fields.ts";
import { keptNote } from "./records.ts";
import { text } from "./reporting.ts";
import { valueField } from "./values.ts";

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
const startingStatus: Readonly<
  Record<StatusList, { meaning?: Meaning; missing: string }>
> = {
  "proposal-statuses": {
    missing: "No proposal status is offered. Add one to the list first.",
  },
  "feature-statuses": {
    meaning: "possible",
    missing: "No status means Possible. Add one to the list first.",
  },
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
  const { meaning, missing } = startingStatus[list];
  return firstOfferedOrRefused(transaction, list, meaning, missing);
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

// What the values a request gives records of a table of the plan are checked against, read once for
// all of them: the table's columns, live or drafted to be added as the editor sees them, and the
// choices they name, with the transaction that checks the records they link to, the editor, who may
// link only to tables they see, and the built-in choices the records name.
export async function columnReads(
  transaction: Transaction,
  editor: Actor,
  table: PlanTable,
  requests: readonly ValuesRequest[],
) {
  const reader: Reader = transaction;
  return {
    reader,
    editor,
    columns: await columnsWithAdded(transaction, editor.user.id, true, table),
    known: await choicesAskedFor(transaction, editor.user.id, requests),
    choices: choiceReads(transaction),
  };
}

export type ColumnReads = Awaited<ReturnType<typeof columnReads>>;

// A record's values in its table's added columns, as a request makes them, from the version shown,
// if any. Those a request names replace those it has, each checked against its column, and every
// required column must then hold one.
export const columnValuesAsked = (
  { reader, editor, columns, known }: ColumnReads,
  request: ValuesRequest,
  current?: Recorded,
): Promise<Recorded> =>
  askedColumnValues(reader, editor, columns, known, request, current);

// What the features or activities a request makes are checked against, read once for all of them:
// their feature teams, and what their values are checked against.
export async function planningReads(
  transaction: Transaction,
  editor: Actor,
  table: "features" | "activities",
  requests: readonly PlanningRequest[],
): Promise<ColumnReads> {
  await checkTeamsForFeatures(
    transaction,
    requests.map(({ featureTeamId }) => featureTeamId),
    editor.user.id,
  );
  return columnReads(transaction, editor, table, requests);
}

// A feature's or an activity's planning fields and column values, as a request makes them, from
// the version shown, if any.
export async function planningRecord(
  reads: ColumnReads,
  request: PlanningRequest,
  current?: Recorded,
): Promise<Recorded> {
  const { choices } = reads;
  return {
    ...(await columnValuesAsked(reads, request, current)),
    name: request.name,
    statusId: await choices.status(
      "feature-statuses",
      request.statusId,
      current?.statusId,
    ),
    priorityId: await choices.optional(
      "feature-priorities",
      request.priorityId,
      current?.priorityId,
    ),
    sizeId: await choices.optional(
      "feature-sizes",
      request.sizeId,
      current?.sizeId,
    ),
    riskId: await choices.optional(
      "feature-risks",
      request.riskId,
      current?.riskId,
    ),
    neededBy: request.neededBy,
    estimateHours: request.estimateHours,
    featureTeamId: request.featureTeamId,
    description: request.description,
    note: keptNote(request.note),
  };
}

// The built-in list each planning field chooses from.
const planningChoices = {
  statusId: "feature-statuses",
  priorityId: "feature-priorities",
  sizeId: "feature-sizes",
  riskId: "feature-risks",
} as const satisfies Readonly<Record<string, BuiltInList>>;

// Refuses a record of a table of the plan as a draft makes it, against the record before it, as a
// fresh change to it is refused: a feature team that can't be chosen, a choice not offered unless
// the record had it, or a column it must fill left empty.
export async function checkPlanningDraft(
  transaction: Transaction,
  editor: Actor,
  table: PlanTable,
  after: Recorded,
  before: Recorded | undefined,
): Promise<void> {
  // The fields are the record's own, named here or by its columns.
  /* eslint-disable security/detect-object-injection */
  const changed = (field: string) => !same(after[field], before?.[field]);
  if (changed("featureTeamId")) {
    await checkTeamsForFeatures(
      transaction,
      [text(after.featureTeamId)],
      editor.user.id,
    );
  }
  for (const [field, list] of Object.entries(planningChoices)) {
    const chosen = after[field];
    if (typeof chosen === "string" && changed(field)) {
      await checkBuiltInChoice(transaction, list, chosen, before?.[field]);
    }
  }
  const columns = await columnsWithAdded(
    transaction,
    editor.user.id,
    true,
    table,
  );
  const values = valuesOf(after);
  const asked = Object.fromEntries(
    columns
      .filter(({ id, type }) => type === "choice" && changed(valueField(id)))
      .map(({ id }) => [id, values.get(id) ?? []]),
  );
  /* eslint-enable security/detect-object-injection */
  checkedValues(
    columns,
    await choicesAskedFor(transaction, editor.user.id, [{ values: asked }]),
    asked,
    before === undefined ? undefined : valuesOf(before),
  );
  refuseUnfilled(editor, columns, after);
}
