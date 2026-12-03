// SPDX-License-Identifier: Apache-2.0

// The members in feature teams' drafts and private changes, as joining and leaving days come while
// they wait. Part of the data access layer.

import {
  featureTeamMemberships,
  inChunks,
  privateChanges,
  type Reader,
} from "@fathom/db";
import { bySubject, dayIn } from "@fathom/shared";
import { and, asc, eq, inArray, lte } from "drizzle-orm";
import type { Transaction } from "./changes.ts";
import type { Recorded } from "./draft-records.ts";
import { memberColumn, recordType } from "./feature-team-records.ts";
import { readTimeZone } from "./today.ts";

export interface Move {
  memberId: string;
  member: boolean;
}

// What a draft or private change held when it was written.
interface Written {
  recordType: string;
  recordId: string;
  fields: Recorded;
  startedFrom?: Recorded;
  writtenAt: Date;
}

// The days a team's lead changes from, which go with the lead.
export const leadDays = ["leadFrom", "hireLeadFrom"];

// A team's drafted fields once others have joined or left it, in order. A lead who has left is no
// lead.
export function afterMoves(fields: Recorded, moves: readonly Move[]): Recorded {
  const now = { ...fields };
  if (Array.isArray(fields.members)) {
    const members = new Set<string>(fields.members.map(String));
    for (const { memberId, member } of moves) {
      if (member) members.add(memberId);
      else members.delete(memberId);
    }
    now.members = [...members].sort();
  }
  const last = moves.filter(({ memberId }) => memberId === fields.leadId);
  if (last.at(-1)?.member !== false) return now;
  return {
    ...Object.fromEntries(
      Object.entries(now).map(([field, value]) => [
        field,
        leadDays.includes(field) ? null : value,
      ]),
    ),
    leadId: null,
  };
}

// A draft holds no day for no lead; the values a change started from keep each field they name.
const withoutNoDays = (fields: Recorded): Recorded =>
  Object.fromEntries(
    Object.entries(fields).filter(
      ([field, value]) => value !== null || !leadDays.includes(field),
    ),
  );

// The drafts or private changes given, a feature team's holding whoever has joined it since they were
// written, and not whoever has left, so each changes only those its makers added or removed.
export async function broughtUpToDate<Row extends Written>(
  reader: Reader,
  rows: readonly Row[],
): Promise<Row[]> {
  const ofTeams = rows.filter((row) => row.recordType === recordType);
  if (ofTeams.length === 0) return [...rows];
  const timeZone = await readTimeZone(reader);
  const moves: (Move & { teamId: string; fromDate: string })[] = [];
  for (const chunk of inChunks(ofTeams.map(({ recordId }) => recordId))) {
    moves.push(
      ...(await reader
        .select({
          teamId: featureTeamMemberships.teamId,
          memberId: memberColumn,
          member: featureTeamMemberships.member,
          fromDate: featureTeamMemberships.fromDate,
        })
        .from(featureTeamMemberships)
        .where(
          and(
            inArray(featureTeamMemberships.teamId, chunk),
            lte(featureTeamMemberships.fromDate, dayIn(timeZone)),
          ),
        )
        .orderBy(asc(featureTeamMemberships.fromDate))),
    );
  }
  const movesOf = bySubject(moves, ({ teamId }) => teamId);
  return rows.map((row) => {
    if (row.recordType !== recordType) return row;
    const written = dayIn(timeZone, row.writtenAt);
    const since = (movesOf.get(row.recordId) ?? []).filter(
      ({ fromDate }) => fromDate > written,
    );
    if (since.length === 0) return row;
    return {
      ...row,
      fields: withoutNoDays(afterMoves(row.fields, since)),
      ...(row.startedFrom === undefined
        ? {}
        : { startedFrom: afterMoves(row.startedFrom, since) }),
    };
  });
}

// Writes everyone's private changes to feature teams up to date, before an approval records who joins
// and leaves, so only the days that came before it are taken as theirs to follow.
export async function keepTeamsUpToDate(
  transaction: Transaction,
): Promise<void> {
  const ofTeams = eq(privateChanges.recordType, recordType);
  const rows = await broughtUpToDate(
    transaction,
    await transaction.select().from(privateChanges).where(ofTeams),
  );
  for (const { userId, recordId, fields, startedFrom } of rows) {
    await transaction
      .update(privateChanges)
      .set({ fields, startedFrom, writtenAt: new Date() })
      .where(
        and(
          ofTeams,
          eq(privateChanges.userId, userId),
          eq(privateChanges.recordId, recordId),
        ),
      );
  }
}
