// SPDX-License-Identifier: Apache-2.0

// Drafting feature teams: adding, changing, removing, discarding and resubmitting teams' drafts and
// their colours, and the steps the other feature team files share. Part of the data access layer.

import { type Database, featureTeams, type Transactor } from "@fathom/db";
import {
  type DataClasses,
  type FeatureTeamChange,
  type FeatureTeamRequest,
  type PaletteColour,
  seesField,
} from "@fathom/shared";
import { randomUUID } from "node:crypto";
import { type Actor, requireFieldEdit } from "../access.ts";
import { ConflictError, ForbiddenError, NotFoundError } from "../errors.ts";
import {
  type Change,
  changesBetween,
  recordChanges,
  type Transaction,
} from "./changes.ts";
import {
  actionTo,
  asDraft,
  clearedRejection,
  type Draft,
  drafted,
  type Recorded,
  requireRejected,
  same,
  tidy,
} from "./draft-records.ts";
import { type DraftsRead, lockDrafts, reopened, writeDraft } from "./drafts.ts";
import { othersGivenBackIn } from "./discard-give-back.ts";
import {
  readLiveTeams,
  readMembers,
  readTeamDrafts,
} from "./feature-team-reads.ts";
import { recordType } from "./feature-team-records.ts";
import { refuseDiscardingOthers } from "./record-discards.ts";
import { fromDay, recordTeamDayChanges } from "./feature-team-days.ts";
import { checkTeamDraft } from "./feature-team-checks.ts";
import {
  datesOnlyHires,
  type DayRefusals,
  daysIn,
  draftingRefusals,
  type Everyone,
  isPlannedHire,
  leadDayFields,
  nextTeamDraft,
} from "./feature-team-rules.ts";
import {
  askedOfToday,
  datedPart,
  movesLeadToday,
  overLaterLead,
  peopleDaysOf,
  takeOutLead,
  writeTeamDraft,
} from "./feature-team-later.ts";
import {
  draftHoldsNotStarted,
  featureTeamTier,
  peopleDraftChanges,
  peopleNamed,
  withoutLeavers,
} from "./feature-team-sight.ts";
import { markedInDiscard } from "./own-taken-back.ts";
import { refuseRemovingNamed } from "./records.ts";
import { readToday } from "./settings.ts";
import { setColourOf } from "./colours.ts";

const noTeam = "There is no such feature team.";

// A team's fields as drafts and the change history hold them: its name, lead, and the day a draft's
// change of lead takes effect, under the new lead, or the old one if none replaces them, when given.
// A person's day and a planned hire's are held apart, in their classes. Its members are worked out
// from allocations, so no draft holds them.
export const featureTeamFields = [
  "name",
  "leadId",
  "leadFrom",
  "hireLeadFrom",
] as const;

export function teamChanges(
  id: string,
  action: Change["action"],
  before: Recorded | undefined,
  after: Recorded | undefined,
  classes: DataClasses,
  live?: Recorded,
): Change[] {
  const tierOf = featureTeamTier(classes);
  const leads: Change[] =
    live !== undefined && movesLeadToday(before, after)
      ? [
          {
            recordType,
            recordId: id,
            action,
            field: "leadId",
            tier: tierOf("leadId"),
            oldValue: before?.leadId ?? null,
            newValue: after?.leadId ?? null,
          },
        ]
      : [];
  return [
    ...changesBetween(
      recordType,
      id,
      action,
      before,
      after,
      featureTeamFields,
      tierOf,
    ),
    ...leads,
  ].map((change) => ({
    ...change,
    ...peopleDaysOf(change.field, before, after, live),
  }));
}

// Those who edit feature teams change them, seeing the org chart they are on and the people in the
// drafts they are sent.
export const changesTeams = (actor: Actor): boolean =>
  actor.permissions.includes("people:view") &&
  actor.permissions.includes("feature-teams:edit");

export function requireChanging(actor: Actor): void {
  if (!changesTeams(actor)) throw new ForbiddenError();
}

export async function saved(
  transaction: Transaction,
  actor: Actor,
  made: Change[],
  kind?: "discard" | "resubmission",
): Promise<string | null> {
  await recordTeamDayChanges(
    transaction,
    actor.user.id,
    kind === "discard" ? markedInDiscard(made) : made,
  );
  return recordChanges(transaction, actor, made, kind);
}

// A change of feature teams by someone who may change them, on the day given or today, in a
// transaction of its own with the drafts locked.
export async function changingTeams<Result>(
  database: Transactor,
  actor: Actor,
  asOf: string | undefined,
  change: (transaction: Transaction, today: string) => Promise<Result>,
): Promise<Result> {
  requireChanging(actor);
  const today = asOf ?? (await readToday(database));
  return database.transaction(async (transaction) => {
    await lockDrafts(transaction);
    return change(transaction, today);
  });
}

// Drafts adding a feature team, with its lead.
export async function createFeatureTeam(
  database: Database,
  actor: Actor,
  request: FeatureTeamRequest,
  asOf?: string,
): Promise<{ id: string; changeSetId: string | null }> {
  return changingTeams(database, actor, asOf, async (transaction, today) => {
    const id = randomUUID();
    const { leadId } = request;
    const everyone = await readMembers(
      transaction,
      leadId === null ? [] : [leadId],
      today,
      actor.user.id,
    );
    const onlyHires = datesOnlyHires([leadId], (one) =>
      isPlannedHire(everyone, one),
    );
    const from = fromDay(actor, request.from, today, {
      datesOnlyHires: onlyHires,
    });
    const after = tidy({
      name: request.name,
      leadId,
      ...leadDayFields(
        from === undefined || leadId === null ? undefined : [leadId, from],
        onlyHires,
      ),
    });
    await checkTeamDraft(
      transaction,
      actor,
      id,
      { live: undefined, team: undefined },
      after,
      { today, dayRefusals: draftingRefusals, everyone },
    );
    await writeDraft(
      transaction,
      actor.user.id,
      recordType,
      id,
      undefined,
      after,
    );
    return {
      id,
      changeSetId: await saved(
        transaction,
        actor,
        asDraft(
          teamChanges(id, "created", undefined, after, actor.dataClasses),
        ),
      ),
    };
  });
}

// A team as it is and as the actor's draft makes it, without anyone who has left, once the drafts
// lock is held, refusing one that is neither live nor in a draft the actor sees.
export async function draftedTeam(
  transaction: Transaction,
  actor: Actor,
  id: string,
  today: string,
  // As a page shows it, so a private change taking back the published draft counts as one.
  read: DraftsRead = {},
) {
  const before = (
    await readLiveTeams(transaction, today, { ids: [id] })
  ).teams.get(id);
  const draft = (
    await readTeamDrafts(transaction, [id], actor.user.id, read)
  ).get(id);
  if (before === undefined && draft === undefined) {
    throw new NotFoundError(noTeam);
  }
  const team = drafted(before, draft);
  return {
    before,
    draft,
    team:
      team &&
      withoutLeavers(
        team,
        await readMembers(transaction, peopleNamed(team), today, actor.user.id),
      ),
  };
}

// The rejection cleared by changing or sending again a draft, as sensitive as what it was made on: a
// draft changing someone who has not started is seen as Personal.
async function clearedTeamRejection(
  transaction: Transaction,
  id: string,
  before: Recorded | undefined,
  draft: Draft | undefined,
  today: string,
  classes: DataClasses,
): Promise<Change[]> {
  if (draft?.state !== "rejected") return [];
  const after = drafted(before, draft);
  const holdsNotStarted = draftHoldsNotStarted(
    before,
    after,
    await readMembers(
      transaction,
      peopleDraftChanges(before, after),
      today,
      undefined,
    ),
  );
  return clearedRejection(
    id,
    holdsNotStarted ? () => classes.startDate : featureTeamTier(classes),
    before,
    draft,
    recordType,
  );
}

// Drafts a change to a feature team: its name, or its lead, from the day given, or from today.
// Proposing feature teams is enough to rename one, as it is to add one.
export async function updateFeatureTeam(
  database: Database,
  actor: Actor,
  id: string,
  asked: FeatureTeamChange,
  asOf?: string,
): Promise<string | null> {
  return changingTeams(database, actor, asOf, async (transaction, today) => {
    const drafts = await draftedTeam(transaction, actor, id, today);
    const isTold = seesField(actor, "featureTeamDates");
    const published = isTold
      ? undefined
      : drafted(
          drafts.before,
          (await readTeamDrafts(transaction, [id])).get(id),
        );
    const { team, was } = overLaterLead(asked, drafts, published);
    const now = { ...drafts, team };
    const change = isTold ? asked : askedOfToday(asked, now.before, team);
    const everyone = await readNamedIn(
      transaction,
      now,
      change,
      today,
      actor.user.id,
    );
    const from = fromDay(
      actor,
      change.from,
      today,
      nextTeamDraft({ before: now.before, team: teamToChange(now) }, change, {
        from: change.from,
        isHire: (memberId) => isPlannedHire(everyone, memberId),
      }),
    );
    const made = await draftTeamChange(
      transaction,
      actor,
      { id, change, from, today },
      now,
      { refusals: draftingRefusals, everyone, was },
    );
    if (team !== drafts.team) {
      await takeOutLead(transaction, actor.user.id, id);
    }
    return made.length === 0 ? null : saved(transaction, actor, made);
  });
}

type DraftedTeamNow = Awaited<ReturnType<typeof draftedTeam>>;

// The team a change is drafted on, refusing one its draft removes.
export function teamToChange({ team }: DraftedTeamNow): Recorded {
  if (team === undefined) {
    throw new ConflictError(
      "This feature team is drafted to be removed. Discard that draft to change the team.",
    );
  }
  return team;
}

// Everyone a team, its draft and a change to it name, so each day is held in its lead's class.
export const readNamedIn = (
  transaction: Transaction,
  { before, team }: DraftedTeamNow,
  change: FeatureTeamChange,
  today: string,
  editor: string,
) =>
  readMembers(
    transaction,
    [
      ...peopleNamed(team),
      ...peopleNamed(before),
      ...(typeof change.leadId === "string" ? [change.leadId] : []),
    ],
    today,
    editor,
  );

// Writes a team's draft with a change made, once the drafts lock is held, as updateFeatureTeam
// describes, returning the changes to record; none when it changes nothing.
export async function draftTeamChange(
  transaction: Transaction,
  actor: Actor,
  {
    id,
    change,
    from,
    today,
  }: {
    id: string;
    change: FeatureTeamChange;
    from: string | undefined;
    today: string;
  },
  now: DraftedTeamNow,
  {
    refusals: dayRefusals,
    everyone,
    was = now.team,
  }: {
    refusals: DayRefusals;
    everyone: Everyone;
    // The team as its maker saw it, where the change isn't made on that.
    was?: Recorded | undefined;
  },
): Promise<Change[]> {
  const { before, draft } = now;
  const team = teamToChange(now);
  const { after } = nextTeamDraft({ before, team }, change, {
    from,
    isHire: (memberId) => isPlannedHire(everyone, memberId),
  });
  await checkTeamDraft(transaction, actor, id, { live: before, team }, after, {
    today,
    dayRefusals,
    everyone,
  });
  const made = teamChanges(
    id,
    "changed",
    was,
    after,
    actor.dataClasses,
    before,
  );
  if (made.length === 0) return [];
  const cleared = await clearedTeamRejection(
    transaction,
    id,
    before,
    draft,
    today,
    actor.dataClasses,
  );
  await writeTeamDraft(transaction, actor, id, before, after, today);
  return [...asDraft(made), ...cleared];
}

// Drafts removing a feature team, which needs the right to edit them; removing one only drafted to
// be added discards that draft.
export async function deleteFeatureTeam(
  database: Database,
  actor: Actor,
  id: string,
  asOf?: string,
): Promise<string | null> {
  return changingTeams(database, actor, asOf, async (transaction, today) => {
    const { before, draft, team } = await draftedTeam(
      transaction,
      actor,
      id,
      today,
    );
    if (team === undefined) return null;
    if (before === undefined) {
      await refuseDiscardingOthers(transaction, actor, recordType, id);
    }
    await refuseRemovingNamed(transaction, "feature-team", [id], actor);
    const cleared = await clearedTeamRejection(
      transaction,
      id,
      before,
      draft,
      today,
      actor.dataClasses,
    );
    await writeDraft(
      transaction,
      actor.user.id,
      recordType,
      id,
      before,
      undefined,
    );
    return saved(
      transaction,
      actor,
      [
        ...asDraft(
          teamChanges(id, "deleted", team, undefined, actor.dataClasses),
        ),
        ...cleared,
      ],
      before === undefined ? "discard" : undefined,
    );
  });
}

// What a discard leaves, beside the team as the published draft makes it: the live team, with, by
// someone who isn't told of people's days, the lead that draft dates. One rejected with such a lead
// stays whole, since they were never shown it.
async function leftByDiscard(
  transaction: Transaction,
  actor: Actor,
  id: string,
  live: Recorded | undefined,
): Promise<{ left: Recorded | undefined; published: Recorded | undefined }> {
  const draft = (await readTeamDrafts(transaction, [id])).get(id);
  const published = drafted(live, draft);
  if (
    live === undefined ||
    published === undefined ||
    seesField(actor, "featureTeamDates")
  ) {
    return { left: live, published };
  }
  const left = datedPart(live, published);
  return {
    left: draft?.state === "rejected" && !same(left, live) ? published : left,
    published,
  };
}

// Discards a team's draft, so it is as it is live, or, for one only drafted to be added, gone.
export async function discardFeatureTeamDraft(
  database: Transactor,
  actor: Actor,
  id: string,
  asOf?: string,
): Promise<string | null> {
  return changingTeams(database, actor, asOf, async (transaction, today) => {
    const { before, draft, team } = await draftedTeam(
      transaction,
      actor,
      id,
      today,
      // A private change setting the published draft back is theirs to discard. Read so only for
      // someone told of people's days: for anyone else the draft may hold a later lead, which their
      // discard would then record.
      { shown: seesField(actor, "featureTeamDates") },
    );
    const isTold = seesField(actor, "featureTeamDates");
    const { left, published } = await leftByDiscard(
      transaction,
      actor,
      id,
      before,
    );
    const keepsDraft = !same(left, before);
    // A draft the discard would leave as it is is one they aren't told of.
    if (
      draft === undefined ||
      (keepsDraft && same(left, drafted(before, draft)))
    ) {
      throw new NotFoundError("This feature team has no draft.");
    }
    await refuseDiscardingOthers(transaction, actor, recordType, id);
    const action = actionTo(team, left);
    // A published rename they had set back goes too, though their own version shows no change.
    const hidesRename =
      published !== undefined &&
      team !== undefined &&
      same(team.name, left?.name);
    const from = hidesRename ? { ...team, name: published.name } : team;
    const cleared = await clearedTeamRejection(
      transaction,
      id,
      before,
      draft,
      today,
      actor.dataClasses,
    );
    const liveValues = new Map(Object.entries(before ?? {}));
    await othersGivenBackIn(
      transaction,
      actor,
      recordType,
      [id],
      () => before,
      isTold
        ? undefined
        : {
            staying: Object.entries(left ?? {}).flatMap(([field, value]) =>
              same(value, liveValues.get(field)) ? [] : [field],
            ),
          },
    );
    await writeDraft(transaction, actor.user.id, recordType, id, before, left);
    return saved(
      transaction,
      actor,
      [
        ...asDraft(
          teamChanges(id, action, from, left, actor.dataClasses, before),
        ).map((change) => ({
          ...change,
          keepsDraft,
          ...(hidesRename && change.field === "name"
            ? { oldValue: team.name }
            : {}),
          // Only a draft they were never shown keeps a name, so theirs goes back to the live one.
          ...(keepsDraft && change.field === "name"
            ? {
                newValue: liveValues.get("name"),
                ...(same(left?.name, liveValues.get("name"))
                  ? {}
                  : { takesBackOwn: true }),
              }
            : {}),
        })),
        ...cleared,
      ],
      "discard",
    );
  });
}

// Sends a rejected draft for approval again, unchanged, clearing its reason.
export async function resubmitFeatureTeamDraft(
  database: Database,
  actor: Actor,
  id: string,
  asOf?: string,
): Promise<string | null> {
  return changingTeams(database, actor, asOf, async (transaction, today) => {
    const { before, draft, team } = await draftedTeam(
      transaction,
      actor,
      id,
      today,
    );
    requireRejected(draft);
    // A rejected removal kept the team, which others may have named since.
    if (draft.action === "deleted") {
      await refuseRemovingNamed(transaction, "feature-team", [id], actor);
    }
    // A person's day before today needs the right to change Personal details, as choosing one does.
    if (Object.values(daysIn(team?.leadFrom)).some((day) => day < today)) {
      requireFieldEdit(actor, "featureTeamDates");
    }
    const made = await clearedTeamRejection(
      transaction,
      id,
      before,
      draft,
      today,
      actor.dataClasses,
    );
    await reopened(transaction, recordType, id);
    return saved(transaction, actor, made, "resubmission");
  });
}

// Sets a team's colour, or removes it, at once, as a manager's team's is.
export async function setFeatureTeamColour(
  database: Database,
  id: string,
  colour: PaletteColour | null,
): Promise<void> {
  await setColourOf(
    database,
    { table: featureTeams, key: featureTeams.id },
    id,
    colour,
    "Only an approved feature team can have a colour.",
  );
}
