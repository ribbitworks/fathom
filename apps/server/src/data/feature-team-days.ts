// SPDX-License-Identifier: Apache-2.0

// The days changes of a feature team's lead take effect from: who may choose one, the checks each
// day passes, and the access history of people's Personal days. Part of the data access layer.

import { type Database, featureTeamLeads, type Reader } from "@fathom/db";
import { editsField, mayDateChange, seesField } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { type Actor, requireView } from "../access.ts";
import { BadRequestError, ForbiddenError } from "../errors.ts";
import type { Change } from "./changes.ts";
import { recordType } from "./feature-team-records.ts";
import {
  type DayRefusals,
  daysIn,
  employmentDayRefusal,
  type Everyone,
  type LeadDay,
  leadDayRefusal,
  type NextTeamDraft,
} from "./feature-team-rules.ts";
import { recordEvents } from "./history.ts";

export function refuseWith(refusal: string | undefined): void {
  if (refusal !== undefined) throw new BadRequestError(refusal);
}

export const changesDates = (actor: Actor) =>
  editsField(actor, "featureTeamDates");

// The day a change of lead takes effect from: today, or another day. For a change whose day is a
// person's, another day needs the classes of data other dates need, and an earlier day the right to
// change feature team dates' class too. A change dating only planned hires reveals no one's Personal
// details, so any day may be chosen, as the hire rules allow; datesOnlyHires decides which, so the
// check and the field the day is held in always agree.
export function fromDay(
  actor: Actor,
  from: string | undefined,
  today: string,
  change: Pick<NextTeamDraft, "datesOnlyHires">,
) {
  if (from === undefined || from === today) return undefined;
  if (change.datesOnlyHires) return from;
  requireView(actor, "orgChartOtherDates");
  if (!mayDateChange(changesDates(actor), from, today)) {
    throw new ForbiddenError(
      "This role can't choose an earlier date. Use today or a later date.",
    );
  }
  return from;
}

// Refuses a day for a change of a team's lead unless it is after the team's latest such change, of
// those the actor is told of: those still to come only where they see people's days.
export async function refuseLeadDayOutOfOrder(
  reader: Reader,
  actor: Actor,
  teamId: string,
  { from, today }: { from: string; today: string },
): Promise<void> {
  const records = await reader
    .select({ fromDate: featureTeamLeads.fromDate })
    .from(featureTeamLeads)
    .where(eq(featureTeamLeads.teamId, teamId));
  refuseWith(
    leadDayRefusal(
      from,
      records
        .map(({ fromDate }) => fromDate)
        .filter((day) => seesField(actor, "featureTeamDates") || day <= today),
    ),
  );
}

// Refuses a day outside someone's employment, or before the month a planned hire is expected.
export function refuseOutsideEmployment(
  day: LeadDay,
  everyone: Everyone,
  refusals: DayRefusals,
): void {
  refuseWith(employmentDayRefusal(day, everyone, refusals));
}

// Records, in the access history, the people whose Personal days of starting or stopping leading a
// team changed. Planned hires' days are held apart, and are General.
export async function recordTeamDayChanges(
  transaction: Pick<Database, "insert">,
  actorId: string,
  made: readonly Change[],
): Promise<void> {
  const subjects = new Set(
    made
      .filter(
        (change) =>
          change.recordType === recordType &&
          change.field === "leadFrom",
      )
      .flatMap((change) => [
        ...Object.keys(daysIn(change.oldValue)),
        ...Object.keys(daysIn(change.newValue)),
      ]),
  );
  await recordEvents(
    transaction,
    [...subjects].map((subjectId) => ({
      actorId,
      action: "personal-changed" as const,
      subjectId,
    })),
  );
}
