// SPDX-License-Identifier: Apache-2.0

// The reads the pages make, each behind the permission its page needs, as the data access layer's
// interface serves them and as a link to a record finds it there. Part of the data access layer.

import type { Database } from "@fathom/db";
import {
  type List,
  opensWith,
  type Permission,
  pageNeeds,
  seesClass,
} from "@fathom/shared";
import {
  type Actor,
  requireAnyPermission,
  requirePermission,
} from "../access.ts";
import { readColumnsOut } from "./column-state.ts";
import { readLists } from "./list-reads.ts";
import * as peopleReads from "./people-table-reads.ts";
import * as projectReads from "./project-reads.ts";
import * as releases from "./releases.ts";

// Every list for those who open Lists. Those who see People read the lists their columns draw on, so
// only those of a class they see.
export async function seenLists(
  database: Database,
  actor: Actor,
): Promise<List[]> {
  requireAnyPermission(actor, ["configuration:view", "people:view"]);
  const lists = await readLists(database, actor);
  if (opensWith(pageNeeds.lists, actor)) return lists;
  return lists.filter(({ visibility }) =>
    seesClass(actor.permissions, visibility),
  );
}

export const streamReaders = ["features:view", "configuration:view"] as const;

export function seenStreams(
  database: Database,
  actor: Actor,
): Promise<releases.StreamRecords> {
  requireAnyPermission(actor, streamReaders);
  return releases.readReleaseStreams(database, actor);
}

// The plan's records, features among them, are read by those who see either, each kind shown only
// to those who may read it.
export const planOrFeatures = ["plan:view", "features:view"] as const;

// The plan's records as the Projects and Features pages read them.
export async function seenPlan(
  database: Database,
  actor: Actor,
): Promise<projectReads.PlanRecords> {
  requireAnyPermission(actor, planOrFeatures);
  return projectReads.readPlanRecords(database, actor);
}

// The columns as their drafts make them, and their order, as the actor may see them, read as of one
// moment, so an approval saved meanwhile is seen whole or not at all.
const readPeopleColumns = (database: Database, actor: Actor) =>
  database.transaction((transaction) => readColumnsOut(transaction, actor), {
    isolationLevel: "repeatable read",
    accessMode: "read only",
  });

export function seenPeopleColumns(database: Database, actor: Actor) {
  requirePermission(actor, "people:view");
  return readPeopleColumns(database, actor);
}

export const peopleReader = "people:view" satisfies Permission;

// People's rows, with the columns People's page shows beside them when asked, read as of one moment.
export function seenPeople(
  database: Database,
  actor: Actor,
  on?: string,
  withColumns = false,
) {
  requirePermission(actor, peopleReader);
  return on === undefined
    ? peopleReads.readPeople(database, actor, { withColumns })
    : peopleReads.readPeopleOn(database, actor, on, { withColumns });
}
