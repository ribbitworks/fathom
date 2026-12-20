// SPDX-License-Identifier: Apache-2.0

// Filling planned hires: one draft spread over the hire, the person who fills it, and the hires
// that report to it. Part of the data access layer.

import { refuseFillingInAllocationDrafts } from "./allocation-moves.ts";
import {
  type Database,
  privateChanges,
  type Reader,
  type Transactor,
} from "@fathom/db";
import { and, eq, inArray, or } from "drizzle-orm";
import {
  decidersOf,
  decides,
  draftKey,
  type DraftsRequest,
  fillSight,
  type HireFill,
  holdsAny,
  type Permission,
  seesEmployment,
  seesField,
} from "@fathom/shared";
import {
  type Actor,
  requirePermission,
  requireSensitivityEdit,
} from "../access.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import { columnsWithAdded } from "./added-columns.ts";
import {
  carriesLeads,
  refuseLeadingAfterEnd,
  teamDraftsBeforeFill,
  teamsLedBy,
  refuseFillingInTeamDrafts,
} from "./feature-team-fills.ts";
import { type Change, recordChanges, type Transaction } from "./changes.ts";
import {
  drafted,
  type Draft,
  type Recorded,
  type Viewer,
} from "./draft-records.ts";
import { givingBackAllBut, type Withheld } from "./discard-give-back.ts";
import { lockDrafts, draftsForRules, readPersonDrafts } from "./drafts.ts";
import { refuseDiscardingOthers } from "./record-discards.ts";
import { recordHiringChanges } from "./hire-fields.ts";
import { readHireDrafts, readLiveHires } from "./hire-reads.ts";
import {
  checkFillManager,
  editsHires,
  requireHiringEdit,
  requirePersonManager,
} from "./hire-checks.ts";
import {
  discardHireDraftIn,
  draftHireAsLive,
  draftHireFilled,
  draftReportsMoved,
  fillableHire,
  resubmitHireDraftIn,
} from "./hires.ts";
import {
  discardPersonDraftIn,
  draftNewPeople,
  draftPersonAsLive,
  draftPersonChange,
  resubmitPersonDraftIn,
} from "./people.ts";
import {
  noPerson,
  recordSensitiveChanges,
  valueFieldsOf,
} from "./person-fields.ts";
import { readLive } from "./people-reads.ts";
import { text } from "./reporting.ts";
import { readToday } from "./settings.ts";
import { refuseFiller } from "./hire-draft-checks.ts";
import { datesOf, refuseHidden } from "./listed-people.ts";
import { personDraftSights } from "./linked-people.ts";

// The drafts of one fill: the hire filled, its person when the fill drafts them, with the fields it
// drafts on someone already in Fathom, and the hires moved to them from a planned manager.
export interface Fill {
  hireId: string;
  personId: string;
  people: string[];
  personFields: string[];
  plannedHires: string[];
}

// The fills in drafts, as the viewer's drafts make them, or as published when there is no viewer:
// each hire drafted as filled, its person's draft, and the hires drafted to report to the person
// while they report to the hire live, which only its fill moves, since a hire only drafted to be
// added cannot be moved by one.
export async function readFills(
  reader: Reader,
  viewer?: Viewer,
): Promise<Fill[]> {
  const hireDrafts = await readHireDrafts(reader, undefined, viewer);
  const live = await readLiveHires(reader, [...hireDrafts.keys()]);
  const now = [...hireDrafts].map(([id, draft]) => ({
    id,
    hire: drafted(live.get(id), draft),
  }));
  const filling = now.flatMap(({ id, hire }) =>
    typeof hire?.filledBy === "string" &&
    live.get(id)?.filledBy !== hire.filledBy
      ? [{ hireId: id, personId: hire.filledBy, hire }]
      : [],
  );
  if (filling.length === 0) return [];
  const personDrafts = await readPersonDrafts(
    reader,
    filling.map(({ personId }) => personId),
    viewer,
  );
  return filling.map(({ hireId, personId, hire }) => {
    const draft = personDrafts.get(personId);
    const personFields = draft === undefined ? [] : fillFields(draft, hire);
    return {
      hireId,
      personId,
      people:
        draft?.action === "created" || personFields.length > 0
          ? [personId]
          : [],
      personFields,
      plannedHires: [
        hireId,
        ...now.flatMap(({ id, hire: report }) =>
          report?.managerId === personId && live.get(id)?.managerId === hireId
            ? [id]
            : [],
        ),
      ],
    };
  });
}

// The fields of someone already in Fathom that a fill of the hire drafts, as their draft holds
// them: the hire's position, its manager, with the line's date, and Has reports for a planned
// manager. Filling is refused while they have a draft of their own, so these are the fill's.
function fillFields(draft: Draft, hire: Recorded): string[] {
  if (draft.action !== "changed") return [];
  return [
    ...(draft.fields.positionId === hire.positionId ? ["positionId"] : []),
    ...(typeof hire.managerId === "string" &&
    draft.fields.managerId === hire.managerId
      ? ["managerId", "managerFrom"]
      : []),
    ...(hire.isManager === true && draft.fields.isManager === true
      ? ["isManager"]
      : []),
  ];
}

const inFill = (
  fill: Fill,
  asked: { people: readonly string[]; plannedHires: readonly string[] },
) =>
  fill.people.some((id) => asked.people.includes(id)) ||
  fill.plannedHires.some((id) => asked.plannedHires.includes(id));

// The kinds of a fill's drafts, and its drafts of each: its person's, when it drafts them, and its
// planned hires'.
const fillKinds = ["person", "planned-hire"] as const;

type FillKind = (typeof fillKinds)[number];

const draftsOf = (fill: Fill): Record<FillKind, string[]> => ({
  person: fill.people,
  "planned-hire": fill.plannedHires,
});

const kindsOf = (fill: Fill): FillKind[] =>
  // The kind is always one of the fixed pair.
  // eslint-disable-next-line security/detect-object-injection
  fillKinds.filter((kind) => draftsOf(fill)[kind].length > 0);

// The kinds of drafts the actor's role approves but whose sight it lacks, as a fill's need it.
const lackingSight = (
  actor: Actor,
  sight: readonly Permission[],
  kinds: readonly FillKind[] = fillKinds,
): FillKind[] =>
  kinds.filter((kind) => {
    const decided = { kind, sight };
    return (
      holdsAny(actor.permissions, decidersOf(decided)) &&
      !decides(actor.permissions, decided)
    );
  });

// The drafts asked for, with every published draft of the fills any of them belong to. Each fill is
// decided only by a role that decides all its kinds of draft with the sight fillSight sets out.
export async function withFills(
  reader: Reader,
  actor: Actor,
  asked: DraftsRequest,
  today: string,
): Promise<DraftsRequest> {
  const people = new Set(asked.people);
  const hires = new Set(asked.plannedHires);
  for (const fill of await readFills(reader)) {
    if (!inFill(fill, asked)) continue;
    const kinds = kindsOf(fill);
    const names = fill.people.length > 0;
    const decidesAll = (carries: boolean) =>
      kinds.every((kind) =>
        decides(actor.permissions, {
          kind,
          sight: fillSight(actor.dataClasses, { names, carries }),
        }),
      );
    if (!decidesAll(false)) {
      throw new ForbiddenError(
        lackingSight(
          actor,
          fillSight(actor.dataClasses, { names, carries: false }),
          kinds,
        ).length > 0
          ? "Filling a planned hire names who fills it, so an Approver who sees start and end dates must decide this draft."
          : "This draft is part of filling a planned hire, which this role can't decide.",
      );
    }
    if ((await carriesLeads(reader, fill.hireId, today)) && !decidesAll(true)) {
      throw new ForbiddenError(
        "Filling this planned hire moves its feature teams too, so an Approver who sees feature teams and Personal details must decide this draft.",
      );
    }
    for (const id of fill.people) people.add(id);
    for (const id of fill.plannedHires) hires.add(id);
  }
  return { ...asked, people: [...people], plannedHires: [...hires] };
}

// The keys of the drafts of published fills whose kind the actor's role approves but whose sight it
// lacks, so another approver must decide them. Only fills whose teams could change that are read
// for them, and none for a role seeing all a fill can need.
export async function fillsBeyondSight(
  reader: Reader,
  actor: Actor,
  today: string,
): Promise<Set<string>> {
  const beyond = new Set<string>();
  const sightOf = (fill: Fill, carries: boolean) =>
    fillSight(actor.dataClasses, { names: fill.people.length > 0, carries });
  const most = lackingSight(
    actor,
    fillSight(actor.dataClasses, { names: true, carries: true }),
  );
  if (most.length === 0) return beyond;
  const fills = await readFills(reader);
  const unsure = fills.filter(
    (fill) => lackingSight(actor, sightOf(fill, false)).length < most.length,
  );
  const carrying = new Set(
    unsure.length === 0
      ? []
      : (
          await teamsLedBy(
            reader,
            unsure.map(({ hireId }) => hireId),
            today,
          )
        ).keys(),
  );
  for (const fill of fills) {
    const ids = draftsOf(fill);
    for (const kind of lackingSight(
      actor,
      sightOf(fill, carrying.has(fill.hireId)),
    )) {
      // The kind is always one of the fixed pair.
      // eslint-disable-next-line security/detect-object-injection
      for (const id of ids[kind]) beyond.add(draftKey(kind, id));
    }
  }
  return beyond;
}

// The team drafts asked for that a fill asked for waits on, which are approved before it.
export async function teamsBeforeFills(
  reader: Reader,
  asked: DraftsRequest,
  today: string,
): Promise<string[]> {
  if (asked.plannedHires.length === 0) return [];
  const waitedOn = new Set<string>();
  for (const { hireId } of await readFills(reader)) {
    if (!asked.plannedHires.includes(hireId)) continue;
    for (const { teamId } of await teamDraftsBeforeFill(
      reader,
      hireId,
      today,
      undefined,
    )) {
      waitedOn.add(teamId);
    }
  }
  return asked.featureTeams.filter((id) => waitedOn.has(id));
}

// The person asked to fill a hire, as the actor's drafts make them, refusing someone with a draft of
// their own, so the fill's draft of them holds only the fill, someone who has left, and someone who
// fills another hire, in a published draft, or live without having started. With no draft, they are as
// they are live. Someone People hides from the actor, and a draft that shows them nothing, are
// answered as no one.
async function fillingPerson(
  transaction: Transaction,
  actor: Actor,
  personId: string,
  hireId: string,
  today: string,
): Promise<Recorded> {
  const columns = await columnsWithAdded(transaction, actor.user.id, true);
  const live = (
    await readLive(transaction, columns, { ids: [personId], asOf: today })
  ).get(personId);
  const draft = (
    await readPersonDrafts(transaction, [personId], actor.user.id)
  ).get(personId);
  if (live === undefined) throw new NotFoundError(noPerson);
  refuseHidden(actor, live, today);
  // A draft that shows the actor nothing is not theirs to know of, as approving it judges it.
  if (
    draft !== undefined &&
    (
      await personDraftSights(
        transaction,
        actor,
        columns,
        {
          live: new Map([[personId, live]]),
          drafts: new Map([[personId, draft]]),
        },
        today,
      )
    )(personId) === "none"
  ) {
    throw new NotFoundError(noPerson);
  }
  const name = String(live.preferredName);
  if (draft !== undefined) {
    throw new ConflictError(
      `${name} has a draft. Approve or discard it before they fill a planned hire.`,
    );
  }
  await refuseFiller(transaction, actor, { ...live, id: personId }, today, {
    editor: actor.user.id,
    except: [hireId],
  });
  return live;
}

// Drafts filling a planned hire, as one change, and returns the change set it was saved in.
export async function fillHire(
  database: Database,
  actor: Actor,
  hireId: string,
  fill: HireFill,
  asOf?: string,
): Promise<string | null> {
  requirePermission(actor, "people:edit");
  requireSensitivityEdit(actor, "hiring-plan");
  const today = asOf ?? (await readToday(database));
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    const { before, hire } = await fillableHire(transaction, actor, hireId);
    await refuseFillingInAllocationDrafts(
      transaction,
      actor,
      hireId,
      fill.by === "existing person" ? fill.personId : null,
      actor.user.id,
    );
    await refuseFillingInTeamDrafts(
      transaction,
      hireId,
      today,
      actor.user.id,
      actor,
    );
    // Someone already in Fathom given no manager keeps the one they have; a new person needs one.
    const keepsOwn = fill.managerId === null && fill.by === "existing person";
    if (
      typeof hire.managerId === "string" &&
      typeof fill.managerId !== "string" &&
      !keepsOwn
    ) {
      await requirePersonManager(transaction, hire.managerId, actor.user.id);
    }
    if (typeof fill.managerId === "string") {
      await checkFillManager(transaction, fill.managerId, actor);
    }
    const hireManager =
      typeof hire.managerId === "string" ? hire.managerId : null;
    const managerId =
      fill.managerId === undefined ? hireManager : fill.managerId;
    const plannedManager = hire.isManager === true;
    const made: Change[] = [];
    let personId: string;
    if (fill.by === "new person") {
      const added = await draftNewPeople(
        transaction,
        actor,
        [
          {
            ...fill,
            positionId: String(hire.positionId),
            managerId,
            isManager: plannedManager,
            carried: valueFieldsOf(hire),
          },
        ],
        today,
      );
      personId = String(added.ids[0]);
      made.push(...added.made);
    } else {
      personId = fill.personId;
      const person = await fillingPerson(
        transaction,
        actor,
        personId,
        hireId,
        today,
      );
      // The refusal would tell when the person leaves, so a drafter who doesn't see end dates leaves
      // it to the Approver, who must.
      if (seesField(actor, "endDate")) {
        await refuseLeadingAfterEnd(
          transaction,
          hireId,
          {
            id: personId,
            name: String(person.preferredName),
            startDate: text(person.startDate),
            endDate: text(person.endDate),
          },
          today,
        );
      }
      // A transfer already reporting to the hire's manager keeps the line they have.
      const moves = managerId !== null && person.managerId !== managerId;
      made.push(
        ...(await draftPersonChange(
          transaction,
          actor,
          personId,
          {
            ...(moves
              ? {
                  managerId,
                  ...(fill.managerFrom === undefined
                    ? {}
                    : { managerFrom: fill.managerFrom }),
                }
              : {}),
            ...(hire.positionId === person.positionId
              ? {}
              : { positionId: String(hire.positionId) }),
            ...(plannedManager ? { isManager: true } : {}),
          },
          today,
        )),
      );
    }
    made.push(
      ...(await draftHireFilled(
        transaction,
        actor,
        { id: hireId, before, hire, managerId: fill.managerId },
        personId,
      )),
    );
    if (plannedManager) {
      made.push(
        ...(await draftReportsMoved(transaction, actor, hireId, personId)),
      );
    }
    await recordSensitiveChanges(transaction, actor.user.id, made);
    await recordHiringChanges(transaction, actor.user.id, made);
    return recordChanges(transaction, actor, made);
  });
}

type Asked = { kind: "person" | "planned-hire"; id: string };

// The fill the draft asked for belongs to, as the actor's drafts make it, if any.
async function fillOf(
  transaction: Transaction,
  actor: Actor,
  { kind, id }: Asked,
): Promise<Fill | undefined> {
  const asked =
    kind === "person"
      ? { people: [id], plannedHires: [] }
      : { people: [], plannedHires: [id] };
  return (await readFills(transaction, actor.user.id)).find((one) =>
    inFill(one, asked),
  );
}

// Refuses changing a fill to a role that may not change both people and the hiring plan, naming
// the fill, rather than whichever of its records comes first.
function requireFillRights(actor: Actor): void {
  if (!editsHires(actor)) {
    throw new ForbiddenError(
      "This draft is part of filling a planned hire, which this role can't change.",
    );
  }
}

const discardIn = (transaction: Transaction, actor: Actor, asked: Asked) =>
  asked.kind === "person"
    ? discardPersonDraftIn(transaction, actor, asked.id)
    : discardHireDraftIn(transaction, actor, asked.id);

// Refuses discarding the draft asked for to anyone who didn't change it, once their role may change
// its kind at all; one with no draft is left for discarding it to refuse as such.
async function refuseDiscardingAsked(
  transaction: Transaction,
  actor: Actor,
  asked: Asked,
): Promise<void> {
  if (asked.kind === "person") requirePermission(actor, "people:edit");
  else requireHiringEdit(actor);
  const found = await draftsForRules(
    transaction,
    asked.kind,
    [asked.id],
    actor.user.id,
  );
  if (found.has(asked.id)) {
    await refuseDiscardingOthers(transaction, actor, asked.kind, asked.id);
  }
}

// Refuses taking a submitted fill out of records the user has private changes to, since the discard
// is submitted at once and would submit those changes with it.
async function refuseOwnChangesAlong(
  transaction: Transaction,
  actor: Actor,
  asked: Asked,
  along: readonly { kind: Asked["kind"]; ids: readonly string[] }[],
): Promise<void> {
  if (
    !(await draftsForRules(transaction, asked.kind, [asked.id])).has(asked.id)
  ) {
    return;
  }
  const [held] = await transaction
    .select({ id: privateChanges.recordId })
    .from(privateChanges)
    .where(
      and(
        eq(privateChanges.userId, actor.user.id),
        or(
          ...along.map(({ kind, ids }) =>
            and(
              eq(privateChanges.recordType, kind),
              inArray(privateChanges.recordId, [...ids]),
            ),
          ),
        ),
      ),
    )
    .limit(1);
  if (held !== undefined) {
    throw new ConflictError(
      "Other drafts in this fill have private changes. Submit or discard those first.",
    );
  }
}

// Discards the draft asked for, and takes its fill, if any, out of the drafts of the fill's other
// records, keeping their other changes: the hire's filler and manager, its person's position,
// manager, Has reports and line, and the hires moved to them, put back as they are live. A person
// only drafted to be added by the fill is discarded with it. The changes to the drafts left in
// place are marked as keeping them, so they stay their makers' drafts.
async function discardWithFill(
  transaction: Transaction,
  actor: Actor,
  asked: Asked,
): Promise<Change[]> {
  const fill = await fillOf(transaction, actor, asked);
  if (fill !== undefined) requireFillRights(actor);
  await refuseDiscardingAsked(transaction, actor, asked);
  if (fill === undefined) return discardIn(transaction, actor, asked);
  // The fill is taken out of each of its records, so none of it goes back to anyone.
  return givingBackAllBut(fillSets(fill), () =>
    discardFillPart(transaction, actor, asked, fill),
  );
}

// The fields a fill sets in each of its records: the hire's filler and manager, and the manager of
// each hire moved to its person, and its people's fields.
const fillSets =
  (fill: Fill): Withheld =>
  (recordType, id) => {
    if (recordType === "person") return fill.personFields;
    return id === fill.hireId ? ["filledBy", "managerId"] : ["managerId"];
  };

async function discardFillPart(
  transaction: Transaction,
  actor: Actor,
  asked: Asked,
  fill: Fill,
): Promise<Change[]> {
  const others = (kind: Asked["kind"], ids: readonly string[]) =>
    ids.filter((id) => !(asked.kind === kind && asked.id === id));
  await refuseOwnChangesAlong(transaction, actor, asked, [
    { kind: "planned-hire", ids: others("planned-hire", fill.plannedHires) },
    { kind: "person", ids: others("person", fill.people) },
  ]);
  const made = await discardIn(transaction, actor, asked);
  const submitted = await readHireDrafts(transaction, [fill.hireId]);
  const isSubmitted =
    submitted.get(fill.hireId)?.fields.filledBy === fill.personId;
  for (const id of others("planned-hire", fill.plannedHires)) {
    made.push(
      ...(await draftHireAsLive(
        transaction,
        actor,
        id,
        fillSets(fill)("planned-hire", id),
        isSubmitted,
      )),
    );
  }
  const personDrafts = await readPersonDrafts(
    transaction,
    fill.people,
    actor.user.id,
  );
  for (const id of others("person", fill.people)) {
    made.push(
      ...(personDrafts.get(id)?.action === "created"
        ? await discardPersonDraftIn(transaction, actor, id)
        : await draftPersonAsLive(
            transaction,
            actor,
            id,
            fillSets(fill)("person", id),
            isSubmitted,
          )),
    );
  }
  const left = new Set([
    ...(
      await readHireDrafts(transaction, fill.plannedHires, actor.user.id)
    ).keys(),
    ...(await readPersonDrafts(transaction, fill.people, actor.user.id)).keys(),
  ]);
  return made.map((change) =>
    left.has(change.recordId) ? { ...change, keepsDraft: true } : change,
  );
}

// Sends the rejected draft asked for for approval again, with the drafts of the rest of its fill,
// if any, that are still rejected, since one changed since has been sent again.
async function resubmitWithFill(
  transaction: Transaction,
  actor: Actor,
  asked: Asked,
): Promise<Change[]> {
  const fill = await fillOf(transaction, actor, asked);
  const records = fill ?? {
    people: asked.kind === "person" ? [asked.id] : [],
    plannedHires: asked.kind === "planned-hire" ? [asked.id] : [],
  };
  if (fill !== undefined) {
    requireFillRights(actor);
  }
  const hireDrafts = await readHireDrafts(
    transaction,
    records.plannedHires,
    actor.user.id,
  );
  const personDrafts = await readPersonDrafts(
    transaction,
    records.people,
    actor.user.id,
  );
  const due = (kind: Asked["kind"], found: typeof hireDrafts) => (id: string) =>
    (asked.kind === kind && asked.id === id) ||
    (found.get(id)?.state === "rejected" &&
      found.get(id)?.unpublished !== true);
  const made: Change[] = [];
  for (const id of records.plannedHires.filter(
    due("planned-hire", hireDrafts),
  )) {
    made.push(...(await resubmitHireDraftIn(transaction, actor, id)));
  }
  for (const id of records.people.filter(due("person", personDrafts))) {
    made.push(...(await resubmitPersonDraftIn(transaction, actor, id)));
  }
  return made;
}

// Refuses the draft of a person People hides from the actor as that of no one, before anything about
// it, such as its fill, is looked at.
async function refuseHiddenAsked(
  reader: Transaction,
  actor: Actor,
  asked: Asked,
): Promise<void> {
  if (asked.kind !== "person" || seesEmployment(actor)) return;
  const dates = (await datesOf(reader, actor, [asked.id])).get(asked.id);
  if (dates !== undefined) refuseHidden(actor, dates, await readToday(reader));
}

// Does one of the two to the draft asked for, in one change, recorded as given.
async function inOneChange(
  database: Transactor,
  actor: Actor,
  asked: Asked,
  how: "discard" | "resubmission",
): Promise<string | null> {
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    await refuseHiddenAsked(transaction, actor, asked);
    const made = await (how === "discard" ? discardWithFill : resubmitWithFill)(
      transaction,
      actor,
      asked,
    );
    await recordSensitiveChanges(transaction, actor.user.id, made);
    await recordHiringChanges(transaction, actor.user.id, made);
    return recordChanges(transaction, actor, made, how);
  });
}

// Discards the draft of the person or planned hire asked for, and, when it is part of a fill, takes
// the fill out of the rest of its records' drafts.
export const discardDraft = (
  database: Transactor,
  actor: Actor,
  asked: Asked,
) => inOneChange(database, actor, asked, "discard");

// Sends the rejected draft of the person or planned hire asked for for approval again, and, when it
// is part of a fill, the rest of the fill with it.
export const resubmitDraft = (database: Database, actor: Actor, asked: Asked) =>
  inOneChange(database, actor, asked, "resubmission");
