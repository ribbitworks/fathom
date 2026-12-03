// SPDX-License-Identifier: Apache-2.0

// Private changes to feature teams over a published draft that stops moving someone from a day of
// their own, as it's discarded or changed. Part of the data access layer.

import { privateChanges } from "@fathom/db";
import { and, eq, inArray } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import {
  type Draft,
  drafted,
  type Recorded,
  same,
  wantsNoDraft,
} from "./draft-records.ts";
import { recordType } from "./feature-team-records.ts";
import {
  datesOf,
  daysIn,
  daysKept,
  memberChanges,
  memberDayFields,
  membersOf,
} from "./feature-team-rules.ts";
import {
  afterMoves,
  keepTeamsUpToDate,
  leadDays,
  type Move,
} from "./feature-team-scheduled.ts";
import { type Row } from "./private-versions.ts";

// Puts back each person a team's draft added or removed from a day of their own, who the draft made
// in its place no longer does.
export function movesDropped(
  live: Recorded | undefined,
  before: Recorded | undefined,
  after: Recorded | undefined,
): Move[] {
  const dated = datesOf(before);
  const { added, removed } = memberChanges(live, before);
  const now = membersOf(after);
  const isDated = (memberId: string) => Object.hasOwn(dated, memberId);
  return [
    ...added
      .filter((one) => isDated(one) && !now.includes(one))
      .map((memberId) => ({ memberId, member: false })),
    ...removed
      .filter((one) => isDated(one) && now.includes(one))
      .map((memberId) => ({ memberId, member: true })),
  ];
}

// A team's fields naming who leads it and from which day.
const leadFields = ["leadId", ...leadDays];

// A private change to a team: the fields as it has them, and where each field its maker changed
// started. One it names a start for, but holds no value of, is put back as it was live.
interface TeamChange {
  fields: Recorded;
  startedFrom: Recorded;
}

// The people a private change over a draft holds as the draft moved them, of those the draft no
// longer moves, parted into those its maker gave another day, who are the maker's own, and the rest.
function heldFrom(
  { fields, startedFrom }: TeamChange,
  dropped: readonly Move[],
): { own: Move[]; inherited: Move[] } {
  const dayOf = (team: Recorded, field: string, memberId: string) =>
    new Map(
      Object.entries(daysIn(new Map(Object.entries(team)).get(field))),
    ).get(memberId);
  const isOwn = ({ memberId }: Move) =>
    [...memberDayFields].some(
      (field) =>
        Object.hasOwn(startedFrom, field) &&
        dayOf(fields, field, memberId) !== dayOf(startedFrom, field, memberId),
    );
  const held = dropped.filter(({ memberId, member }) =>
    [fields, { ...fields, ...startedFrom }].every(
      (team) => membersOf(team).includes(memberId) !== member,
    ),
  );
  return {
    own: held.filter(isOwn),
    inherited: held.filter((move) => !isOwn(move)),
  };
}

// A team's fields with some people moved, and without the days given them.
function movedWithoutDays(team: Recorded, moves: readonly Move[]): Recorded {
  const moved = new Set(moves.map(({ memberId }) => memberId));
  return {
    ...Object.fromEntries(
      Object.entries(team).map(([field, value]) => [
        field,
        memberDayFields.has(field)
          ? (daysKept(value, (memberId) => !moved.has(memberId)) ?? null)
          : value,
      ]),
    ),
    ...("members" in team
      ? { members: afterMoves({ members: team.members }, moves).members }
      : {}),
  };
}

// A team as everyone sees it now, and whether that is as it is live, with no draft.
interface Published {
  team: Recorded;
  isLive: boolean;
}

// A private change made over a draft that no longer dates someone, without them: their day went with
// the draft, so they would otherwise join or leave from today. Someone its maker gave another day is
// the maker's own, and a lead who can't join now gives way to the lead everyone sees. What is left as
// it is live is dropped only once there is no draft, since a change left empty discards one.
export function withMovesDropped<Held extends TeamChange>(
  change: Held,
  dropped: readonly Move[],
  { team, isLive }: Published,
): Held {
  const { fields, startedFrom } = change;
  // Holding no members leaves them as they are, rather than leaving nobody.
  if (!Array.isArray(fields.members)) return change;
  const { own, inherited } = heldFrom(change, dropped);
  const changesMembers =
    Object.hasOwn(startedFrom, "members") || own.length > 0;
  const losesLead = inherited.some(
    ({ memberId }) => memberId === fields.leadId,
  );
  const changes = (names: Iterable<string>) =>
    [...names].some((field) => Object.hasOwn(startedFrom, field));
  if (
    own.length + inherited.length === 0 ||
    !(
      changesMembers ||
      changes(memberDayFields) ||
      (losesLead && changes(leadFields))
    )
  ) {
    return change;
  }
  const shown = new Map(Object.entries(team));
  const leadShown = (names: readonly string[]): Recorded =>
    losesLead
      ? Object.fromEntries(
          names.map((field) => [field, shown.get(field) ?? null]),
        )
      : {};
  const now = {
    ...movedWithoutDays(fields, inherited),
    ...leadShown(leadFields),
  };
  const isLeftOut = (field: string, value: unknown) =>
    ((memberDayFields.has(field) || leadDays.includes(field)) &&
      value === null) ||
    (isLive &&
      (field === "members" || (losesLead && field === "leadId")) &&
      same(value, shown.get(field)));
  return {
    ...change,
    fields: Object.fromEntries(
      Object.entries(now).filter(([field, value]) => !isLeftOut(field, value)),
    ),
    startedFrom: {
      ...movedWithoutDays(
        changesMembers
          ? { members: fields.members, ...startedFrom }
          : startedFrom,
        [...own, ...inherited],
      ),
      ...leadShown(
        leadFields.filter((field) => Object.hasOwn(startedFrom, field)),
      ),
    },
  };
}

// Keeps everyone's private changes to the feature teams published meaning what their makers meant,
// where publishing changes or discards a draft that dated someone. Given the teams as they were.
export async function keepOverTeamsPublished(
  transaction: Transaction,
  {
    live,
    theirs,
  }: {
    live: ReadonlyMap<string, Recorded>;
    theirs: ReadonlyMap<string, Draft>;
  },
  published: readonly Pick<
    Row,
    "recordType" | "recordId" | "action" | "fields"
  >[],
): Promise<void> {
  const droppedFrom = new Map(
    published
      .filter((row) => row.recordType === recordType)
      .map((row) => {
        const { recordId } = row;
        const before = live.get(recordId);
        // A discard, like a removal waiting for approval, leaves the team as it is live.
        const team = { ...before, ...row.fields };
        const dropped = movesDropped(
          before,
          drafted(before, theirs.get(recordId)),
          team,
        );
        return [
          recordId,
          { dropped, now: { team, isLive: wantsNoDraft(row) } },
        ] as const;
      })
      .filter(([, { dropped }]) => dropped.length > 0),
  );
  if (droppedFrom.size === 0) return;
  await keepTeamsUpToDate(transaction);
  const rows = await transaction
    .select()
    .from(privateChanges)
    .where(
      and(
        eq(privateChanges.recordType, recordType),
        inArray(privateChanges.recordId, [...droppedFrom.keys()]),
      ),
    );
  for (const row of rows) {
    // Only the teams it names are read.
    const { dropped, now: shown } = droppedFrom.get(row.recordId) as {
      dropped: Move[];
      now: Published;
    };
    const now = withMovesDropped(row, dropped, shown);
    await transaction
      .update(privateChanges)
      .set({
        fields: now.fields,
        startedFrom: now.startedFrom,
        writtenAt: new Date(),
      })
      .where(
        and(
          eq(privateChanges.recordType, recordType),
          eq(privateChanges.recordId, row.recordId),
          eq(privateChanges.userId, row.userId),
        ),
      );
  }
}
