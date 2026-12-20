// SPDX-License-Identifier: Apache-2.0

// Drafting changes to customers, projects with their milestones, proposals and features. Part of
// the data access layer; the caller checks the actor may change the kind, and a feature's customers
// and feature team are checked here, since they take more than changing features.

import type { Database } from "@fathom/db";
import {
  type CustomerRequest,
  cycleOrderProblem,
  notOfFeatureStream,
  featureNamerKeys,
  type FeatureProjectsRequest,
  type FeatureRequest,
  type MilestoneRequest,
  type PlanAddingRequests,
  tableRecordKinds,
  type ProjectRequest,
  type ProposalRequest,
  type RemovalReasonRequest,
  removalReasonsAfter,
  withRemovalReason,
  type DraftSight,
  type RecordRef,
  type RecordType,
} from "@fathom/shared";
import { randomUUID } from "node:crypto";
import type { Actor } from "../access.ts";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  refuseRows,
  rowsChecked,
} from "../errors.ts";
import type { Added, Saved, Transaction } from "./changes.ts";
import { type Recorded, same, unseenDraft } from "./draft-records.ts";
import { readColumnsState, unseenColumns } from "./column-state.ts";
import { refuseFeatureFieldChanges } from "./feature-field-editors.ts";
import { milestonesOf } from "./project-kinds.ts";
import { text } from "./reporting.ts";
import {
  checkPlanColumns,
  columnReads,
  type ColumnReads,
  columnValuesAsked,
  planningReads,
  planningRecord,
  readsChanging,
} from "./planning-records.ts";
import {
  addedOnly,
  linkedIds,
  linkingTo,
  recordExists,
  type RecordsState,
  shownVersion,
  stateOf,
  versionOf,
} from "./record-state.ts";
import {
  changeableRecord,
  drafting,
  saveRecordDraft,
  rowMisfits,
  saveRecordDrafts,
  type Wanted,
} from "./record-drafting.ts";
import { withUsedRecords } from "./bound-drafts.ts";
import { discardRecordAtOnce } from "./discard-at-once.ts";
import { keptNote, noDraft, readDraftsAgain, recordKinds } from "./records.ts";
import {
  linkingTableOf,
  readRecordsShown,
  sightOfDraft,
} from "./linked-people.ts";
import { hiddenPeople } from "./listed-people.ts";
import { untoldPeople } from "./named-leavers.ts";
import { shownPeople } from "./people-reads.ts";
import { readToday } from "./settings.ts";
import {
  ownersDecided,
  planOut,
  type PlanRecords,
  reasonsOf,
  seenField,
} from "./project-reads.ts";

// Runs a change, and answers with every record as the editor now sees them. The change writes only
// drafts, since the answer reads only them again.
export async function changingPlan(
  database: Database,
  editor: Actor,
  change: (
    transaction: Transaction,
    state: RecordsState,
  ) => Promise<string | null>,
  asOf?: string,
): Promise<Saved<PlanRecords>> {
  const today = asOf ?? (await readToday(database));
  return drafting(database, editor.user.id, async (transaction, state) => {
    const changeSetId = await change(transaction, state);
    const now = await readDraftsAgain(
      transaction,
      editor.user.id,
      state,
      recordKinds,
      { shown: true },
    );
    return {
      result: await planOut(transaction, editor, now, today),
      changeSetId,
    };
  });
}

// Reads what new records of a kind are checked against, once for all of them, and answers how each
// is made from its request, refusing what the maker may not add.
export type NewRecords<Request> = (
  transaction: Transaction,
  maker: Actor,
  requests: readonly Request[],
) => Promise<(request: Request) => Promise<Recorded>>;

// Adds records of one kind in one change set, all or none, each judged against the others as they
// will all be, and answers with their identifiers in the order asked.
export async function addingPlan<Request>(
  database: Database,
  maker: Actor,
  type: RecordType,
  requests: readonly Request[],
  newRecords: NewRecords<Request>,
): Promise<Added<PlanRecords>> {
  const adding = requests.map((request) => ({ id: randomUUID(), request }));
  const saved = await changingPlan(
    database,
    maker,
    async (transaction, state) => {
      const made = await newRecords(transaction, maker, requests);
      const asked = await rowsChecked(
        adding,
        async ({ id, request }): Promise<Wanted> => ({
          type,
          id,
          record: await made(request),
        }),
      );
      const wanted = asked.made.flatMap((one, row) =>
        one === undefined ? [] : [{ one, row }],
      );
      // The rows that passed are judged by the plan's rules too, so one add names every refusal.
      if (asked.refused.length > 0) {
        refuseRows(
          [
            ...asked.refused,
            ...rowMisfits(
              maker,
              state,
              wanted.map(({ one }) => one),
            ).map(({ row, error }) => ({
              // Each judged row is one wanted.
              // eslint-disable-next-line security/detect-object-injection
              row: (wanted[row] as { row: number }).row,
              error,
            })),
          ],
          requests.length,
        );
      }
      return saveRecordDrafts(
        transaction,
        maker,
        state,
        wanted.map(({ one }) => one),
        { asRows: true },
      );
    },
  );
  return { ...saved, ids: adding.map(({ id }) => id) };
}

// Refuses deciding a project's or proposal's draft that gives or takes an owner the actor doesn't
// see, as a feature team's draft naming someone hidden is refused, since the actor can't tell what it
// does. A feature's or an activity's draft is judged by the shared rule for drafts seen in part: one
// holding no field the actor sees is no draft to them, and one holding some is refused. The plan's
// records are read through the decision's one read of them.
export async function checkRecordsAsked(
  transaction: Transaction,
  actor: Actor,
  records: readonly RecordRef[],
  today: string,
  asking: "approve" | "reject",
  readState: () => Promise<RecordsState>,
): Promise<void> {
  if (records.length === 0) return;
  const state = await readState();
  // Approving a draft approves those it uses, so each of them is checked too; rejecting rejects only
  // those asked for.
  const decided =
    asking === "approve" ? withUsedRecords(state, records) : records;
  const hidden = await hiddenPeople(
    transaction,
    actor,
    ownersDecided(state, decided),
    "projects",
    today,
  );
  const unseen = unseenColumns(await readColumnsState(transaction), actor);
  const sights: DraftSight[] = [];
  for (const type of new Set(decided.map((record) => record.type))) {
    const { live, drafts } = stateOf(state, type);
    const ids = new Set(
      decided.flatMap((record) => (record.type === type ? [record.id] : [])),
    );
    const asked = new Map([...drafts].filter(([id]) => ids.has(id)));
    const shown = await readRecordsShown(
      transaction,
      actor,
      {
        live: new Map([...live].filter(([id]) => asked.has(id))),
        drafts: asked,
      },
      linkingTableOf(type) ?? "features",
      today,
    );
    for (const id of asked.keys()) {
      sights.push(sightOfDraft(shown, id, (field) => seenField(unseen, field)));
    }
  }
  if (sights.includes("none")) throw new NotFoundError(noDraft);
  if (hidden.size > 0 || sights.includes("part")) {
    throw new ForbiddenError(unseenDraft);
  }
}

// The owner a request gives a record: the current one when the request names the owner the actor is
// shown, which for one hidden from them is none, so a save never changes an owner they can't see;
// otherwise one of People as the actor sees them.
async function ownerFor(
  transaction: Transaction,
  actor: Actor,
  requested: string | null,
  had: unknown,
  today?: string,
): Promise<string | null> {
  const current = typeof had === "string" ? had : null;
  const hidden = await hiddenPeople(
    transaction,
    actor,
    [requested, current].filter((id): id is string => id !== null),
    "projects",
    today ?? (await readToday(transaction)),
  );
  const shown = current !== null && hidden.has(current) ? null : current;
  if (requested === shown) return current;
  if (requested === null) return null;
  await refuseOwnersUnseen(transaction, actor, [requested]);
  return requested;
}

// Refuses an owner asked for who isn't one of People as the actor sees them.
async function refuseOwnersUnseen(
  transaction: Transaction,
  actor: Actor,
  asked: readonly string[],
): Promise<void> {
  if (asked.length === 0) return;
  const today = await readToday(transaction);
  const shown = await shownPeople(transaction, actor, asked, today);
  const untold = await untoldPeople(transaction, actor, asked);
  if (asked.some((id) => !shown.has(id) || untold.has(id))) {
    throw new BadRequestError("Choose an owner from People");
  }
}

// Refuses new records' owners as a change's are refused, reading People once for all of them.
const refuseNewOwnersUnseen = (
  transaction: Transaction,
  maker: Actor,
  requests: readonly { ownerId: string | null }[],
) =>
  refuseOwnersUnseen(
    transaction,
    maker,
    requests.flatMap(({ ownerId }) => (ownerId === null ? [] : [ownerId])),
  );

// Refuses a proposal as a draft makes it, against the proposal before it, as proposalRecord
// refuses a request: a status not offered unless it had it, or what it shares with projects.
export async function checkProposalDraft(
  transaction: Transaction,
  reads: ColumnReads,
  after: Recorded,
  before: Recorded | undefined,
  today: string,
): Promise<void> {
  await reads.choices.status(
    "proposal-statuses",
    String(after.statusId),
    before?.statusId,
  );
  await checkOwnedDraft(transaction, reads, after, before, today);
}

// Refuses a project or proposal as a draft makes it, against the record before it, as a fresh
// change to it is refused: its values in its table's columns, or a new owner who isn't one of People
// as the actor sees them.
export async function checkOwnedDraft(
  transaction: Transaction,
  reads: ColumnReads,
  after: Recorded,
  before: Recorded | undefined,
  today: string,
): Promise<void> {
  await checkPlanColumns(reads, after, before);
  if (!same(after.ownerId, before?.ownerId)) {
    await ownerFor(
      transaction,
      reads.editor,
      text(after.ownerId),
      before?.ownerId,
      today,
    );
  }
}

// A customer, project, proposal, or feature, as a request adds or changes it.
export type PlanRecordRequest =
  | { type: "customer"; request: CustomerRequest }
  | { type: "project"; request: ProjectRequest }
  | { type: "proposal"; request: ProposalRequest }
  | { type: "feature"; request: FeatureRequest };

export type PlanKind = PlanRecordRequest["type"];

type AddedKind = Exclude<keyof PlanAddingRequests, "activity">;

// Records of one kind of the plan's, other than activities, as a request adds them.
export type PlanAdding<Kinds extends AddedKind = AddedKind> = {
  [Kind in Kinds]: { type: Kind; requests: PlanAddingRequests[Kind][] };
}[Kinds];

// A customer as a request makes it, from the version shown, if any.
const customerRecord = async (
  reads: ColumnReads,
  request: CustomerRequest,
  current?: Recorded,
) => ({
  ...(await columnValuesAsked(reads, request, current, current)),
  name: request.name,
  description: request.description,
  note: keptNote(request.note),
});

export async function changeCustomer(
  database: Database,
  maker: Actor,
  id: string,
  request: CustomerRequest,
): Promise<Saved<PlanRecords>> {
  return changingPlan(database, maker, async (transaction, state) => {
    const customer = changeableRecord(state, "customer", id);
    return saveRecordDraft(
      transaction,
      maker,
      state,
      "customer",
      id,
      await customerRecord(
        readsChanging(
          await columnReads(transaction, maker, "customers", [request]),
          state,
          "customer",
          id,
        ),
        request,
        customer,
      ),
    );
  });
}

// A project as a request makes it, with the owner it is given, from the version shown, if any.
const projectRecord = async (
  reads: ColumnReads,
  request: ProjectRequest,
  ownerId: string | null,
  current?: Recorded,
) => ({
  ...(await columnValuesAsked(reads, request, current, current)),
  name: request.name,
  externalId: request.externalId,
  ownerId,
  customerIds: request.customerIds,
  proposalIds: request.proposalIds,
  featureIds: request.featureIds,
});

// A proposal as a request makes it, with the owner it is given, and its values in Proposals' added
// columns, from the version shown, if any.
async function proposalRecord(
  reads: ColumnReads,
  request: ProposalRequest,
  ownerId: string | null,
  current?: Recorded,
) {
  return {
    ...(await columnValuesAsked(reads, request, current, current)),
    name: request.name,
    externalId: request.externalId,
    link: request.link,
    ownerId,
    customerIds: request.customerIds,
    statusId: await reads.choices.status(
      "proposal-statuses",
      request.statusId,
      current?.statusId,
    ),
    featureIds: request.featureIds,
    estimateHours: request.estimateHours,
    removalReasons: removalReasonsAfter(
      reasonsOf(current),
      linkedIds(current, "featureIds"),
      request.featureIds,
    ),
  };
}

// What each kind with an owner makes of a request, given the owner and the version shown, if any.
type OwnedRecord<Request> = (
  reads: ColumnReads,
  request: Request,
  ownerId: string | null,
  current?: Recorded,
) => Promise<Recorded>;

type OwnedTable = "projects" | "proposals";

// How a kind with an owner is changed by a request.
const changingOwned =
  <Request extends ProjectRequest | ProposalRequest>(
    table: OwnedTable,
    recordOf: OwnedRecord<Request>,
  ) =>
  async (
    database: Database,
    maker: Actor,
    id: string,
    request: Request,
  ): Promise<Saved<PlanRecords>> =>
    changingPlan(database, maker, async (transaction, state) => {
      // The table is one of the two above.
      // eslint-disable-next-line security/detect-object-injection
      const type = tableRecordKinds[table];
      const current = changeableRecord(state, type, id);
      const ownerId = await ownerFor(
        transaction,
        maker,
        request.ownerId,
        current.ownerId,
      );
      const reads = readsChanging(
        await columnReads(transaction, maker, table, [request]),
        state,
        type,
        id,
      );
      return saveRecordDraft(
        transaction,
        maker,
        state,
        type,
        id,
        await recordOf(reads, request, ownerId, current),
      );
    });

export const changeProject = changingOwned("projects", projectRecord);

export const changeProposal = changingOwned("proposals", proposalRecord);

// How a kind with an owner is made new from its requests.
const newOwned =
  <Request extends ProjectRequest | ProposalRequest>(
    table: OwnedTable,
    recordOf: OwnedRecord<Request>,
  ): NewRecords<Request> =>
  async (transaction, maker, requests) => {
    await refuseNewOwnersUnseen(transaction, maker, requests);
    const reads = await columnReads(transaction, maker, table, requests);
    return (request) => recordOf(reads, request, request.ownerId);
  };

const featureReads = (
  transaction: Transaction,
  maker: Actor,
  requests: readonly FeatureRequest[],
) => planningReads(transaction, maker, "features", requests);

// A feature as a request makes it: its planning fields, then its customers, and its start and target
// cycles. A start after the target is refused, in words naming the cycle the request moves; a start
// of another schedule than the target's, as a cycle that isn't the feature's schedule's.
async function featureRecord(
  reads: ColumnReads,
  request: FeatureRequest,
  current?: Recorded,
) {
  const { start, target } = request;
  if (start !== null && target !== null) {
    if (start.streamId !== target.streamId) {
      throw new ConflictError(notOfFeatureStream);
    }
    const problem = cycleOrderProblem(
      { start: start.cycle, target: target.cycle },
      current?.startCycle === start.cycle ? "target" : "start",
    );
    if (problem !== undefined) throw new BadRequestError(problem);
  }
  return {
    ...(await planningRecord(reads, request, current)),
    customerIds: request.customerIds,
    targetStreamId: target?.streamId ?? null,
    targetCycle: target?.cycle ?? null,
    startStreamId: start?.streamId ?? null,
    startCycle: start?.cycle ?? null,
  };
}

export async function changeFeature(
  database: Database,
  maker: Actor,
  id: string,
  request: FeatureRequest,
): Promise<Saved<PlanRecords>> {
  return changingPlan(database, maker, async (transaction, state) => {
    const feature = changeableRecord(state, "feature", id);
    const record = await featureRecord(
      readsChanging(
        await featureReads(transaction, maker, [request]),
        state,
        "feature",
        id,
      ),
      request,
      feature,
    );
    refuseFeatureFieldChanges(maker, feature, record, "feature");
    return saveRecordDraft(transaction, maker, state, "feature", id, record);
  });
}

// What else each kind that names features keeps once the features it names change: a proposal,
// the reason for each feature removed from it.
const keptWithScope: Readonly<
  Record<
    keyof typeof featureNamerKeys,
    (change: { record: Recorded; featureIds: readonly string[] }) => Recorded
  >
> = {
  project: () => ({}),
  proposal: ({ record, featureIds }) => ({
    removalReasons: removalReasonsAfter(
      reasonsOf(record),
      linkedIds(record, "featureIds"),
      featureIds,
    ),
  }),
};

// Adds a feature to, or takes it from, each project and proposal whose naming of it the request
// changes, as their drafts, in one change set. Those whose naming it keeps are left as they are, and
// so is one drafted to be removed that the request leaves out, since a view of the drafts applied
// does not show it.
export async function changeFeatureProjects(
  database: Database,
  maker: Actor,
  featureId: string,
  request: FeatureProjectsRequest,
): Promise<Saved<PlanRecords>> {
  return changingPlan(database, maker, async (transaction, state) => {
    if (shownVersion(state, "feature", featureId) === undefined) {
      throw new NotFoundError("There is no such feature.");
    }
    const wanted = Object.entries(featureNamerKeys).flatMap(([kind, key]) => {
      const type = kind as keyof typeof featureNamerKeys;
      // The key is always one of the fixed keys.
      // eslint-disable-next-line security/detect-object-injection
      const named = request[key];
      if (named === undefined) return [];
      const asked = new Set(named);
      const naming = linkingTo(state, type, "featureIds").get(featureId) ?? [];
      const changing = [
        ...naming.filter((id) => !asked.has(id)),
        ...[...asked].filter((id) => !naming.includes(id)),
      ];
      return changing.map((id) => {
        if (
          recordExists(state, type, id) &&
          versionOf(state, type, id) === undefined
        ) {
          throw new ConflictError(
            `The ${type} ${String(shownVersion(state, type, id)?.name)} is drafted to be removed, so it can't be changed.`,
          );
        }
        const record = changeableRecord(state, type, id);
        const others = linkedIds(record, "featureIds").filter(
          (other) => other !== featureId,
        );
        const featureIds = asked.has(id)
          ? [...others, featureId].sort()
          : others;
        // The kind is always one of the fixed kinds above.
        // eslint-disable-next-line security/detect-object-injection
        const kept = keptWithScope[type]({
          record,
          featureIds,
        });
        return { type, id, record: { ...record, featureIds, ...kept } };
      });
    });
    return saveRecordDrafts(transaction, maker, state, wanted);
  });
}

// Changes the reason for removing a feature from a proposal, while a draft removes it.
export async function changeRemovalReason(
  database: Database,
  maker: Actor,
  featureId: string,
  proposalId: string,
  request: RemovalReasonRequest,
): Promise<Saved<PlanRecords>> {
  return changingPlan(database, maker, async (transaction, state) => {
    const proposal = changeableRecord(state, "proposal", proposalId);
    const live = stateOf(state, "proposal").live.get(proposalId);
    if (
      !linkedIds(live, "featureIds").includes(featureId) ||
      linkedIds(proposal, "featureIds").includes(featureId)
    ) {
      throw new ConflictError(
        "This feature isn't drafted to be removed from the proposal, so it needs no reason.",
      );
    }
    return saveRecordDraft(transaction, maker, state, "proposal", proposalId, {
      ...proposal,
      removalReasons: withRemovalReason(
        reasonsOf(proposal),
        featureId,
        request.removalReason,
      ),
    });
  });
}

// A project's milestone to change, refusing one of another project.
function projectMilestone(
  state: RecordsState,
  projectId: string,
  id: string,
): Recorded {
  const milestone = changeableRecord(state, "milestone", id);
  if (milestone.projectId !== projectId) {
    throw new NotFoundError("There is no such milestone in this project.");
  }
  return milestone;
}

// A project's milestone as a request makes it, from the version shown, if any.
const milestoneRecord = async (
  reads: ColumnReads,
  projectId: string,
  request: MilestoneRequest,
  current?: Recorded,
) => ({
  ...(await columnValuesAsked(reads, request, current, current)),
  projectId,
  name: request.name,
  date: request.date,
  customerDelivery: request.customerDelivery,
});

// How each kind is made new from its requests. A milestone's project is checked as any link is.
const newRecords: {
  [Kind in AddedKind]: NewRecords<PlanAddingRequests[Kind]>;
} = {
  customer: async (transaction, maker, requests) => {
    const reads = await columnReads(transaction, maker, "customers", requests);
    return (request) => customerRecord(reads, request);
  },
  project: newOwned("projects", projectRecord),
  proposal: newOwned("proposals", proposalRecord),
  feature: async (transaction, maker, requests) => {
    const reads = await featureReads(transaction, maker, requests);
    return async (request) => {
      const record = await featureRecord(reads, request);
      refuseFeatureFieldChanges(maker, undefined, record, "feature");
      return record;
    };
  },
  milestone: async (transaction, maker, requests) => {
    const reads = await columnReads(transaction, maker, "milestones", requests);
    return ({ projectId, ...request }) =>
      milestoneRecord(reads, projectId, request);
  },
};

export const addRecords = <Kind extends AddedKind>(
  database: Database,
  maker: Actor,
  { type, requests }: PlanAdding<Kind>,
) =>
  // eslint-disable-next-line security/detect-object-injection
  addingPlan(database, maker, type, requests, newRecords[type]);

export async function changeMilestone(
  database: Database,
  maker: Actor,
  projectId: string,
  id: string,
  request: MilestoneRequest,
): Promise<Saved<PlanRecords>> {
  return changingPlan(database, maker, async (transaction, state) => {
    const milestone = projectMilestone(state, projectId, id);
    return saveRecordDraft(
      transaction,
      maker,
      state,
      "milestone",
      id,
      await milestoneRecord(
        readsChanging(
          await columnReads(transaction, maker, "milestones", [request]),
          state,
          "milestone",
          id,
        ),
        projectId,
        request,
        milestone,
      ),
    );
  });
}

// Drafts removing a record, refusing one another record still uses; removing one only drafted to
// be added discards its draft, as records.ts discards drafts. A project is removed with its
// milestones.
export async function removing(
  database: Database,
  maker: Actor,
  type: RecordType,
  id: string,
  check: (state: RecordsState) => void,
): Promise<string | null> {
  const discards = await drafting(
    database,
    maker.user.id,
    (_transaction, state) => {
      check(state);
      return Promise.resolve(addedOnly(state, type, id));
    },
  );
  if (discards) return discardRecordAtOnce(database, maker, type, id);
  return drafting(database, maker.user.id, (transaction, state) => {
    check(state);
    const wanted: Wanted[] = [{ type, id, record: undefined }];
    if (type === "project") {
      for (const milestone of milestonesOf(state, id)) {
        if (versionOf(state, "milestone", milestone) !== undefined) {
          changeableRecord(state, "milestone", milestone);
          wanted.push({ type: "milestone", id: milestone, record: undefined });
        }
      }
    }
    return saveRecordDrafts(transaction, maker, state, wanted);
  });
}

export async function removeRecord(
  database: Database,
  maker: Actor,
  type: PlanKind | "activity",
  id: string,
): Promise<string | null> {
  return removing(database, maker, type, id, (state) => {
    changeableRecord(state, type, id);
  });
}

export async function removeMilestone(
  database: Database,
  maker: Actor,
  projectId: string,
  id: string,
): Promise<string | null> {
  return removing(database, maker, "milestone", id, (state) => {
    projectMilestone(state, projectId, id);
  });
}
