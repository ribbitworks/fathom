// SPDX-License-Identifier: Apache-2.0

// Finding the record a link names by its key, through the read of the page that shows it. Part of
// the data access layer.

import type { Database } from "@fathom/db";
import {
  type ColumnTable,
  type FoundRecord,
  opensWith,
  type PageRecordKind,
  pageNeeds,
  planColumnsIn,
  planTables,
  type RecordKeyKind,
  type RecordLookup,
  recordPage,
} from "@fathom/shared";
import type { Actor } from "../access.ts";
import { accountExists } from "./accounts.ts";
import { historyShowsRemoval } from "./change-history.ts";
import { readFeatureTeams } from "./feature-team-reads.ts";
import { readLiveHires } from "./hire-reads.ts";
import {
  seenLists,
  seenPeopleColumns,
  seenPlan,
  seenStreams,
} from "./page-reads.ts";
import { readKeyedRecord } from "./record-keys.ts";
import { createRoleAdministration } from "./role-administration.ts";
import { type PageReads, shownRecord, unlessRefused } from "./shown-records.ts";

// What a link to a record opens, when the reader may see the record, as its page reads it.
export type Found = Omit<FoundRecord, "result">;

export type Finder = (actor: Actor, id: string) => Promise<Found | undefined>;

// How each kind's records are found, which the compiler checks names every kind.
export type Finders = Record<RecordKeyKind, Finder>;

const nothing: RecordLookup = { result: "nothing" };

const among = (records: readonly { id: string }[], id: string) =>
  records.some((record) => record.id === id);

interface ShownColumns {
  table: ColumnTable;
  fields: readonly { id: string; name: string }[];
}

// Each table's columns the reader's pages show, with none of a page the reader may not open.
export async function shownColumns(
  database: Database,
  actor: Actor,
  reads: PageReads = {},
): Promise<ShownColumns[]> {
  const plan = await unlessRefused(
    async () => (reads.plan ??= seenPlan(database, actor)),
  );
  const schedules = await unlessRefused(
    async () => (reads.streams ??= seenStreams(database, actor)),
  );
  const people = await unlessRefused(async () =>
    seenPeopleColumns(database, actor),
  );
  return [
    ...(plan === undefined
      ? []
      : planTables.map((table): ShownColumns => ({
          table,
          fields: planColumnsIn(plan, table).fields,
        }))),
    ...(schedules === undefined
      ? []
      : [
          {
            table: "releases" as const,
            fields: schedules.releaseColumns.fields,
          },
          {
            table: "schedules" as const,
            fields: schedules.scheduleColumns.fields,
          },
        ]),
    ...(people === undefined
      ? []
      : [{ table: "people" as const, fields: people.fields }]),
  ];
}

// How a link finds each kind of record: in the read of the page that shows it.
export function createRecordFinders(database: Database): Finders {
  const shown =
    (kind: PageRecordKind): Finder =>
    async (actor, id) =>
      (await shownRecord(database, actor, kind, id)) === undefined
        ? undefined
        : { kind, id };
  const roleAdministration = createRoleAdministration(database);
  return {
    feature: shown("feature"),
    activity: shown("activity"),
    project: shown("project"),
    proposal: shown("proposal"),
    customer: shown("customer"),
    milestone: shown("milestone"),
    release: shown("release"),
    schedule: shown("schedule"),
    person: shown("person"),
    // A planned hire once filled opens the person who filled it, to a reader who sees them; until
    // then People shows the hire in their place.
    hire: async (actor, id) => {
      const filledBy = (await readLiveHires(database, [id])).get(id)?.filledBy;
      if (
        typeof filledBy === "string" &&
        (await shownRecord(database, actor, "person", filledBy)) !== undefined
      ) {
        return { kind: "person", id: filledBy };
      }
      return shown("hire")(actor, id);
    },
    team: async (actor, id) =>
      among((await readFeatureTeams(database, actor)).teams, id)
        ? { kind: "team", id }
        : undefined,
    list: async (actor, id) =>
      among(await seenLists(database, actor), id)
        ? { kind: "list", id }
        : undefined,
    column: async (actor, id) => {
      const on = (await shownColumns(database, actor)).find(({ fields }) =>
        among(fields, id),
      );
      return on === undefined
        ? undefined
        : { kind: "column", id, table: on.table };
    },
    account: async (_actor, id) =>
      (await accountExists(database, id)) ? { kind: "account", id } : undefined,
    role: async (actor, id) =>
      among(await roleAdministration.listRoles(actor), id)
        ? { kind: "role", id }
        : undefined,
  };
}

export async function findKeyedRecord(
  database: Database,
  finders: Finders,
  actor: Actor,
  kind: RecordKeyKind,
  keyNumber: number,
): Promise<RecordLookup> {
  const id = await readKeyedRecord(database, kind, keyNumber);
  if (id === undefined) return nothing;
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  const found = await unlessRefused(async () => finders[kind](actor, id));
  if (found !== undefined) {
    return opensWith(pageNeeds[recordPage(found)], actor)
      ? { result: "found", ...found }
      : nothing;
  }
  return (await historyShowsRemoval(database, actor, id))
    ? { result: "removed", kind, id }
    : nothing;
}
