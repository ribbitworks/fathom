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
import {
  BadRequestError,
  ConflictError,
  type RequestError,
} from "../errors.ts";
import {
  readLeadsOfTeamsLedBy,
  readTeamDrafts,
  teamDraftsOf,
} from "./feature-team-reads.ts";
import { datesPerson } from "./feature-team-records.ts";
import { readToday } from "./settings.ts";

// Why each feature team named can't be chosen, by its ID: one not live, or one a draft the editor,
// when given, sees removes.
export async function teamRefusals(
  reader: Reader,
  named: readonly (string | null)[],
  editor: string | undefined,
): Promise<Map<string, RequestError>> {
  const ids = [...new Set(named.filter((id): id is string => id !== null))];
  const refusals = new Map<string, RequestError>();
  if (ids.length === 0) return refusals;
  const live = new Set<string>();
  for (const chunk of inChunks(ids)) {
    for (const { id } of await reader
      .select({ id: featureTeams.id })
      .from(featureTeams)
      .where(inArray(featureTeams.id, chunk))) {
      live.add(id);
    }
  }
  for (const id of ids) {
    if (!live.has(id)) {
      refusals.set(
        id,
        new BadRequestError("Choose a feature team that has been approved."),
      );
    }
  }
  const drafts = await readTeamDrafts(reader, [...live], editor);
  for (const id of live) {
    if (removedWhenApplied({ draft: drafts.get(id) })) {
      refusals.set(
        id,
        new ConflictError(
          "This feature team is drafted to be removed. Choose another.",
        ),
      );
    }
  }
  return refusals;
}

// Refuses feature teams that can't be chosen, one not approved before one drafted to be removed.
export async function checkTeamsForFeatures(
  reader: Reader,
  named: readonly (string | null)[],
  editor: string | undefined,
): Promise<void> {
  const refusals = [...(await teamRefusals(reader, named, editor)).values()];
  const refused =
    refusals.find((error) => error instanceof BadRequestError) ?? refusals[0];
  if (refused !== undefined) throw refused;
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
