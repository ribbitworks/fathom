// SPDX-License-Identifier: Apache-2.0

// One live record of every kind a link names, stored straight in the database, with who sees each,
// for the tests of what a link or a page's read finds.

import {
  activities,
  customers,
  cyclePatterns,
  type Database,
  features,
  featureTeams,
  fields,
  lists,
  milestones,
  people,
  plannedHires,
  projects,
  proposals,
  releases,
  releaseStreams,
  roles,
  users,
  insertPeople,
} from "@fathom/db";
import type { Permission, RecordKeyKind, RecordLookup } from "@fathom/shared";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { randomUUID } from "node:crypto";
import { builtInChoice, testPosition, unique } from "./test-app.ts";

// One live record of every kind, the table it is kept in, whether a role holding some permissions
// finds it, and what its link finds for a role that does.
export interface KindCase {
  kind: RecordKeyKind;
  id: string;
  table: PgTable & { id: PgColumn };
  seenBy: (granted: readonly Permission[]) => boolean;
  found?: Partial<Extract<RecordLookup, { result: "found" }>>;
}

export async function recordOfEveryKind(
  connection: Database,
): Promise<KindCase[]> {
  const id = () => randomUUID();
  const ids = {
    customer: id(),
    project: id(),
    proposal: id(),
    feature: id(),
    activity: id(),
    milestone: id(),
    schedule: id(),
    release: id(),
    person: id(),
    hire: id(),
    team: id(),
    list: id(),
    peopleColumn: id(),
    featuresColumn: id(),
  };
  await connection
    .insert(customers)
    .values({ id: ids.customer, name: unique("Fictional Customer") });
  await connection
    .insert(projects)
    .values({ id: ids.project, name: unique("Fictional Project") });
  await connection.insert(proposals).values({
    id: ids.proposal,
    name: unique("Fictional Proposal"),
    statusId: await builtInChoice(connection, "proposal-statuses"),
  });
  await connection.insert(features).values({
    id: ids.feature,
    name: unique("Fictional Feature"),
    statusId: await builtInChoice(connection, "feature-statuses", "planned"),
  });
  await connection.insert(activities).values({
    id: ids.activity,
    projectId: ids.project,
    name: unique("Fictional Activity"),
    statusId: await builtInChoice(connection, "feature-statuses", "planned"),
  });
  await connection.insert(milestones).values({
    id: ids.milestone,
    projectId: ids.project,
    name: unique("Fictional Milestone"),
    date: "2027-03-01",
  });
  await connection.insert(releaseStreams).values({
    id: ids.schedule,
    name: unique("Fictional Stream"),
  });
  await connection.insert(cyclePatterns).values({
    streamId: ids.schedule,
    startsOn: "2027-01-01",
    length: 3,
    unit: "months",
    naming: "{YY}.{N}",
  });
  await connection.insert(releases).values({
    id: ids.release,
    streamId: ids.schedule,
    name: unique("Fictional Release"),
    firstCycle: "2027-01-01",
    lastCycle: "2027-01-01",
  });
  await insertPeople(connection, [
    {
      id: ids.person,
      preferredName: unique("Fictional Person"),
      employeeId: unique("E-KEY"),
      positionId: testPosition,
      startDate: "2020-01-01",
    },
  ]);
  await connection.insert(plannedHires).values({
    id: ids.hire,
    requisition: unique("REQ-KEY"),
    positionId: testPosition,
    stateId: await builtInChoice(connection, "hiring-states", "open"),
  });
  await connection
    .insert(featureTeams)
    .values({ id: ids.team, name: unique("Fictional Team") });
  await connection
    .insert(lists)
    .values({ id: ids.list, name: unique("Fictional List") });
  await connection.insert(fields).values([
    {
      id: ids.peopleColumn,
      tableName: "people",
      name: unique("Fictional Column"),
      listId: ids.list,
    },
    {
      id: ids.featuresColumn,
      tableName: "features",
      name: unique("Fictional Score"),
      type: "number",
      visibility: "general",
    },
  ]);
  const accountId = randomUUID();
  await connection.insert(users).values({
    id: accountId,
    name: unique("Fictional Account"),
    email: `${randomUUID()}@example.test`,
  });
  const roleId = randomUUID();
  await connection
    .insert(roles)
    .values({ id: roleId, name: unique("Fictional Role") });
  const anyOf =
    (...needed: Permission[]) =>
    (granted: readonly Permission[]) =>
      needed.some((permission) => granted.includes(permission));
  const plan = anyOf("plan:view");
  const administration = anyOf("administration:view");
  // Each comes before what it belongs to, so the cases can be removed in order.
  return [
    { kind: "milestone", id: ids.milestone, table: milestones, seenBy: plan },
    {
      kind: "activity",
      id: ids.activity,
      table: activities,
      seenBy: anyOf("features:view"),
    },
    { kind: "customer", id: ids.customer, table: customers, seenBy: plan },
    { kind: "project", id: ids.project, table: projects, seenBy: plan },
    { kind: "proposal", id: ids.proposal, table: proposals, seenBy: plan },
    {
      kind: "feature",
      id: ids.feature,
      table: features,
      seenBy: anyOf("features:view"),
    },
    {
      kind: "release",
      id: ids.release,
      table: releases,
      seenBy: anyOf("features:view"),
    },
    {
      kind: "schedule",
      id: ids.schedule,
      table: releaseStreams,
      seenBy: anyOf("features:view", "configuration:view"),
    },
    {
      kind: "person",
      id: ids.person,
      table: people,
      seenBy: anyOf("people:view"),
    },
    {
      kind: "hire",
      id: ids.hire,
      table: plannedHires,
      seenBy: anyOf("people:view"),
    },
    {
      kind: "team",
      id: ids.team,
      table: featureTeams,
      seenBy: (granted) =>
        granted.includes("people:view") &&
        granted.includes("feature-teams:view"),
    },
    {
      kind: "column",
      id: ids.peopleColumn,
      table: fields,
      seenBy: anyOf("people:view"),
      found: { table: "people" },
    },
    {
      kind: "column",
      id: ids.featuresColumn,
      table: fields,
      seenBy: anyOf("features:view"),
      found: { table: "features" },
    },
    {
      kind: "list",
      id: ids.list,
      table: lists,
      seenBy: anyOf("configuration:view"),
    },
    { kind: "account", id: accountId, table: users, seenBy: administration },
    { kind: "role", id: roleId, table: roles, seenBy: administration },
  ];
}
