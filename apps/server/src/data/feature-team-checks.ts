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
  type DayRefusals,
  type Everyone,
  type MemberDay,
  membersOf,
  membersRefusal,
  nameIsTaken,
  teamChanged,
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
  const changed = teamChanged(live, team, after, today);
  const { added, lead } = changed;
  const leadId = text(after.leadId);
  const everyone =
    read ??
    (await readMembers(
      transaction,
      [
        ...added,
        ...[...changed.dated, ...changed.today].map(({ memberId }) => memberId),
        ...(leadId === null ? [] : [leadId]),
      ],
      today,
      actor.user.id,
    ));
  checkMembers(actor, added, membersOf(after), leadId, everyone);
  const onTeam = (days: readonly Omit<MemberDay, "teamId">[]): MemberDay[] =>
    days.map((day) => ({ teamId: id, ...day }));
  refusePlannedHireDays(onTeam(changed.today), everyone, dayRefusals);
  await refuseDaysOutOfOrder(
    transaction,
    onTeam(changed.dated),
    everyone,
    dayRefusals,
  );
  if (lead === undefined) return;
  if (lead.day !== undefined) {
    await refuseLeadDayOutOfOrder(transaction, actor, id, {
      from: lead.day,
      today,
    });
  }
  if (lead.id === null) return;
  await refuseLeadOffTeam(
    transaction,
    id,
    lead.id,
    lead.day ?? today,
    lead.joinsOn,
  );
  if (lead.day !== undefined) {
    refuseOutsideEmployment(
      { teamId: id, memberId: lead.id, from: lead.day },
      everyone,
      dayRefusals,
    );
  }
}
