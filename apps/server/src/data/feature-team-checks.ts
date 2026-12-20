// SPDX-License-Identifier: Apache-2.0

// The rules a feature team as a change makes it goes through, shared by drafting a change and by
// publishing a private one. Part of the data access layer.

import { nameTaken } from "@fathom/shared";
import { type Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { type Transaction } from "./changes.ts";
import { type Recorded, same } from "./draft-records.ts";
import {
  refuseLeadDayOutOfOrder,
  refuseOutsideEmployment,
  refuseWith,
} from "./feature-team-days.ts";
import { readMembers, readTeamNames } from "./feature-team-reads.ts";
import {
  type DayRefusals,
  type Everyone,
  leadDaysChecked,
  leadChanged,
  leadRefusal,
  nameIsTaken,
} from "./feature-team-rules.ts";

const teamNameTaken = nameTaken("feature team");

export async function refuseTakenName(
  transaction: Transaction,
  name: string,
  except: string,
  editor: string,
): Promise<void> {
  if (nameIsTaken(await readTeamNames(transaction, editor), name, except)) {
    throw new ConflictError(teamNameTaken);
  }
}

// Refuses a feature team as a change makes it, from the team before it and as it is live: a name
// another team has, a new lead who can't lead, and a lead's day outside their employment or before
// a planned hire is expected, or before the team's latest change of lead. A planned hire is checked
// from today when no day is given, since the month it's expected is General.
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
  const lead = leadChanged(live, team, after);
  if (lead === undefined) return;
  if (lead.day !== undefined) {
    await refuseLeadDayOutOfOrder(transaction, actor, id, {
      from: lead.day,
      today,
    });
  }
  if (lead.id === null) return;
  const everyone =
    read ?? (await readMembers(transaction, [lead.id], today, actor.user.id));
  refuseWith(leadRefusal(actor, lead.id, everyone));
  const checked = { leadId: lead.id, day: lead.day };
  for (const day of leadDaysChecked(id, checked, everyone, today)) {
    refuseOutsideEmployment(day, everyone, dayRefusals);
  }
}
