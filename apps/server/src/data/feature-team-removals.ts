// SPDX-License-Identifier: Apache-2.0

// The guards feature teams keep on removing their leads, people and planned hires, and on features
// naming a team. Part of the data access layer.

import { featureTeams, inChunks, type Reader } from "@fathom/db";
import {
  bySubject,
  type ClassAccess,
  inForceOn,
  inForceOrLater,
  removedWhenApplied,
  seesField,
} from "@fathom/shared";
import { inArray } from "drizzle-orm";
import { BadRequestError, ConflictError } from "../errors.ts";
import {
  readLeadsOfTeamsLedBy,
  readTeamDrafts,
  teamDraftsOf,
} from "./feature-team-reads.ts";
import { datesPerson } from "./feature-team-records.ts";
import { readToday } from "./settings.ts";

// Refuses the feature teams named for features unless each is live and no draft the editor, when
// given, sees removes it.
export async function checkTeamsForFeatures(
  reader: Reader,
  named: readonly (string | null)[],
  editor: string | undefined,
): Promise<void> {
  const ids = [...new Set(named.filter((id): id is string => id !== null))];
  if (ids.length === 0) return;
  const live = new Set<string>();
  for (const chunk of inChunks(ids)) {
    for (const { id } of await reader
      .select({ id: featureTeams.id })
      .from(featureTeams)
      .where(inArray(featureTeams.id, chunk))) {
      live.add(id);
    }
  }
  if (ids.some((id) => !live.has(id))) {
    throw new BadRequestError("Choose a feature team that has been approved.");
  }
  const drafts = await readTeamDrafts(reader, ids, editor);
  if (ids.some((id) => removedWhenApplied({ draft: drafts.get(id) }))) {
    throw new ConflictError(
      "This feature team is drafted to be removed. Choose another.",
    );
  }
}

// Whether any of the people or planned hires given leads a team today, and whether any does today or
// is planned to later.
async function leadTodayOrLater(
  reader: Reader,
  ids: readonly string[],
  today: string,
): Promise<{ today: boolean; everyDay: boolean }> {
  const records = await readLeadsOfTeamsLedBy(reader, ids);
  const teams = [...bySubject(records, ({ teamId }) => teamId).values()];
  const isOne = (leadId: string | null | undefined) =>
    typeof leadId === "string" && ids.includes(leadId);
  return {
    today: teams.some((team) => isOne(inForceOn(team, today)?.leadId)),
    everyDay: teams.some((team) =>
      team.some(
        (record) => isOne(record.leadId) && inForceOrLater(record, team, today),
      ),
    ),
  };
}

// The fields of every team's draft, as the editor, when given, sees the drafts.
async function draftedTeams(reader: Reader, editor: string | undefined) {
  return (await teamDraftsOf(reader, editor)).map(({ fields }) => fields);
}

// Why removing someone leading a team is refused: a person, or a planned hire.
export const onTeamsRefusals = {
  person: {
    leads: "This person leads a feature team. Choose another lead first.",
    leadsLater: "This person can't be removed yet.",
  },
  plannedHire: {
    leads: "This planned hire leads a feature team. Choose another lead first.",
    leadsLater: "This planned hire can't be removed yet.",
  },
};

// Refuses removing people, or planned hires, who lead a feature team, today, later, or in a draft,
// as the editor, when given, sees the drafts. Someone who doesn't see the days leads change isn't told
// why where they only lead later.
export async function refuseRemovingOnTeams(
  reader: Reader,
  ids: readonly string[],
  refusals: (typeof onTeamsRefusals)[keyof typeof onTeamsRefusals],
  editor: string | undefined,
  access: ClassAccess,
): Promise<void> {
  const today = await readToday(reader);
  const inDrafts = await draftedTeams(reader, editor);
  for (const chunk of inChunks([...ids])) {
    const leading = await leadTodayOrLater(reader, chunk, today);
    const drafted = inDrafts.filter(({ leadId }) =>
      chunk.includes(String(leadId)),
    );
    if (!leading.everyDay && drafted.length === 0) continue;
    const isToldWhy =
      seesField(access, "featureTeamDates") ||
      leading.today ||
      drafted.some((fields) => !datesPerson(fields));
    throw new ConflictError(isToldWhy ? refusals.leads : refusals.leadsLater);
  }
}
