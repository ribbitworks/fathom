// SPDX-License-Identifier: Apache-2.0

// Fictional columns on Proposals working out a team: an Estimate, a Kick-off and a Delivery date, and
// a Calculated team size between them; and a Team size, with a Calculated end date from the
// Kick-off for that team. Adding them, with some proposals' values, and removing them. A
// development-only package, never in the runtime image.

import {
  type Database,
  drafts,
  fieldValues,
  fields,
  privateChanges,
  proposals,
  recordChanges,
  valueField,
} from "@fathom/db";
import { fictionalId } from "@fathom/fixtures";
import { addDays } from "@fathom/shared";
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { proposalId } from "./projects.ts";
import { recorded } from "./recorded.ts";

export const effortColumnId = fictionalId("field:proposal-effort");
export const kickOffColumnId = fictionalId("field:proposal-kick-off");
export const deliveryColumnId = fictionalId("field:proposal-delivery");
export const teamNeededColumnId = fictionalId("field:proposal-team-needed");
export const teamSizeColumnId = fictionalId("field:proposal-team-size");
export const finishColumnId = fictionalId("field:proposal-finish");

const onProposals = {
  tableName: "proposals",
  visibility: "general",
  multiple: false,
  required: false,
} as const;

// Each column with its settings, those a calculation works from before it.
const seededColumns = [
  { id: effortColumnId, name: "Estimate", type: "effort" },
  { id: kickOffColumnId, name: "Kick-off", type: "date" },
  { id: deliveryColumnId, name: "Delivery", type: "date" },
  { id: teamSizeColumnId, name: "Team size", type: "number" },
  {
    id: teamNeededColumnId,
    name: "Team needed",
    type: "calculated_team_size",
    calculation: {
      start: { column: kickOffColumnId },
      end: { column: deliveryColumnId },
      effort: { column: effortColumnId },
    },
  },
  {
    id: finishColumnId,
    name: "Finish",
    type: "calculated_end_date",
    calculation: {
      start: { column: kickOffColumnId },
      effort: { column: effortColumnId },
      team: { column: teamSizeColumnId },
    },
  },
].map((column) => ({ ...onProposals, ...column }));

const seededColumnIds = seededColumns.map(({ id }) => id);

// Each proposal's values, by its key: its Effort in hours, and its dates as days from the reference
// date. One has a Delivery, for the team it needs; another a Team size, for the day it finishes.
export const seededTeamValues: readonly {
  proposal: string;
  effortHours: number;
  kickOff: number;
  delivery?: number;
  teamSize?: number;
}[] = [
  { proposal: "wifi", effortHours: 2400, kickOff: 140, delivery: 320 },
  { proposal: "cranes", effortHours: 1200, kickOff: 90, teamSize: 2 },
];

const valuesOf = (referenceDate: string) =>
  seededTeamValues.flatMap((held) => {
    const owner = { proposalId: proposalId(held.proposal) };
    const day = (days: number) => addDays(referenceDate, days);
    return [
      { ...owner, fieldId: effortColumnId, number: held.effortHours },
      { ...owner, fieldId: kickOffColumnId, date: day(held.kickOff) },
      ...(held.delivery === undefined
        ? []
        : [{ ...owner, fieldId: deliveryColumnId, date: day(held.delivery) }]),
      ...(held.teamSize === undefined
        ? []
        : [{ ...owner, fieldId: teamSizeColumnId, number: held.teamSize }]),
    ];
  });

// Adds the columns, with the proposals' values, unless any is there already or a proposal they name
// isn't. Returns whether it added them.
export async function seedTeamSize(
  database: Database,
  referenceDate: string,
): Promise<boolean> {
  return database.transaction(async (transaction) => {
    const [column] = await transaction
      .select({ id: fields.id })
      .from(fields)
      .where(inArray(fields.id, seededColumnIds));
    const named = seededTeamValues.map(({ proposal }) => proposalId(proposal));
    const held = await transaction
      .select({ id: proposals.id })
      .from(proposals)
      .where(inArray(proposals.id, named));
    if (column !== undefined || held.length < named.length) return false;
    await transaction.insert(fields).values(seededColumns);
    await transaction.insert(fieldValues).values(valuesOf(referenceDate));
    await recordChanges(
      transaction,
      null,
      seededColumns.flatMap(({ id, ...settings }) =>
        recorded("field", id, "created", settings),
      ),
    );
    return true;
  });
}

// Removes the columns, with every value in them and every draft of them or that gives one a value,
// so the proposals can go.
export async function unseedTeamSize(database: Database): Promise<void> {
  await database.transaction(async (transaction) => {
    for (const table of [drafts, privateChanges]) {
      await transaction
        .delete(table)
        .where(
          or(
            and(
              eq(table.recordType, "field"),
              inArray(table.recordId, seededColumnIds),
            ),
            and(
              eq(table.recordType, "proposal"),
              or(
                ...seededColumnIds.map(
                  (id) => sql`${table.fields} ? ${valueField(id)}::text`,
                ),
              ),
            ),
          ),
        );
    }
    for (const columnId of seededColumnIds) {
      const [column] = await transaction
        .delete(fields)
        .where(eq(fields.id, columnId))
        .returning();
      if (column === undefined) continue;
      const { id, ...settings } = column;
      await recordChanges(
        transaction,
        null,
        recorded("field", id, "deleted", settings),
      );
    }
  });
}
