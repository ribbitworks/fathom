// SPDX-License-Identifier: Apache-2.0

// The rules a feature team as a change makes it goes through, shared by drafting a change and by
// publishing a private one. Part of the data access layer.

import { type Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { type Transaction } from "./changes.ts";
import { type Recorded, same } from "./draft-records.ts";
import {
  refuseDaysOutOfOrder,
  refuseLeadDayOutOfOrder,
  refuseLeadOffTeam,
  refuseOutsideEmployment,
  refusePlannedHireDays,
  refuseWith,
} from "./feature-team-days.ts";
import { readMembers, readTeamNames } from "./feature-team-reads.ts";
import {
  datesOf,
  type DayRefusals,
  type Everyone,
  leadDatesOf,
  type MemberDay,
  membersOf,
  membersRefusal,
  nameIsTaken,
} from "./feature-team-rules.ts";
import { text } from "./reporting.ts";

const nameTaken = "Another feature team has that name";

export async function refuseTakenName(
  transaction: Transaction,
  name: string,
  except: string,
  editor: string,
): Promise<void> {
  if (nameIsTaken(await readTeamNames(transaction, editor), name, except)) {
    throw new ConflictError(nameTaken);
  }
}

export function checkMembers(
  actor: Actor,
  added: readonly string[],
  members: readonly string[],
  leadId: unknown,
  everyone: Everyone,
): void {
  refuseWith(membersRefusal(actor, added, members, leadId, everyone));
}

// Refuses a feature team as a change makes it, from the team before it and as it is live: a name
// another team has, members who can't join, days that would never take effect or fall outside
// someone's employment or before a planned hire is expected, and a new lead who isn't on the team on
// the day, or whose day comes before the team's latest change of lead.
export async function checkTeamDraft(
  transaction: Transaction,
  actor: Actor,
  id: string,
  { live, team }: { live: Recorded | undefined; team: Recorded | undefined },
  after: Recorded,
  {
    today,
    dayRefusals,
    everyone: read,
  }: {
    today: string;
    dayRefusals: DayRefusals;
    // Everyone the change names, where the caller has read them already.
    everyone?: Everyone;
  },
): Promise<void> {
  if (!same(after.name, team?.name)) {
    await refuseTakenName(transaction, String(after.name), id, actor.user.id);
  }
  const members = membersOf(after);
  const were = membersOf(team);
  const added = members.filter((one) => !were.includes(one));
  const removed = were.filter((one) => !members.includes(one));
  const days = datesOf(after);
  const wereDays = datesOf(team);
  // The days are the team's own, by the members they name.
  /* eslint-disable security/detect-object-injection */
  const dated = Object.keys(days).filter(
    (memberId) => days[memberId] !== wereDays[memberId],
  );
  const leadId = text(after.leadId);
  // Those whose day the change takes away, still joining or leaving.
  const wasLive = membersOf(live);
  const undated = Object.keys(wereDays).filter(
    (memberId) =>
      days[memberId] === undefined &&
      members.includes(memberId) !== wasLive.includes(memberId),
  );
  const everyone =
    read ??
    (await readMembers(
      transaction,
      [
        ...new Set([
          ...added,
          ...removed,
          ...dated,
          ...undated,
          ...(leadId === null ? [] : [leadId]),
        ]),
      ],
      today,
      actor.user.id,
    ));
  checkMembers(actor, added, members, leadId, everyone);
  const dayOf = (memberId: string, from: string): MemberDay => ({
    teamId: id,
    memberId,
    from,
    ...(members.includes(memberId) ? {} : { leaves: true as const }),
  });
  // Those joining or leaving with no day of their own do so today.
  refusePlannedHireDays(
    [...new Set([...added, ...removed, ...undated])]
      .filter((memberId) => days[memberId] === undefined)
      .map((memberId) => dayOf(memberId, today)),
    everyone,
    dayRefusals,
  );
  await refuseDaysOutOfOrder(
    transaction,
    dated.map((memberId) => dayOf(memberId, days[memberId] as string)),
    everyone,
    dayRefusals,
  );
  /* eslint-enable security/detect-object-injection */
  // A lead the team has live is no change; one the draft already had is checked again only where
  // the change gives it another day.
  const leadKept =
    leadId === text(team?.leadId) &&
    same(leadDatesOf(after), leadDatesOf(team));
  if (leadKept || leadId === text(live?.leadId)) return;
  const [leadDay] = Object.values(leadDatesOf(after));
  if (leadDay !== undefined) {
    await refuseLeadDayOutOfOrder(transaction, id, leadDay);
  }
  if (leadId === null) return;
  // A lead not on the team live joins it on their day in the draft, or today.
  const joinsOn = membersOf(live).includes(leadId)
    ? undefined
    : // The lead is one of the team's members, by whom its days are kept.
      // eslint-disable-next-line security/detect-object-injection
      (days[leadId] ?? today);
  await refuseLeadOffTeam(transaction, id, leadId, leadDay ?? today, joinsOn);
  if (leadDay !== undefined) {
    refuseOutsideEmployment(
      { teamId: id, memberId: leadId, from: leadDay },
      everyone,
      dayRefusals,
    );
  }
}
