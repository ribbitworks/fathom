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
  // The record's name as its page shows it.
  name: string;
  found?: Partial<Extract<RecordLookup, { result: "found" }>>;
}

export async function recordOfEveryKind(
  connection: Database,
): Promise<KindCase[]> {
  const id = () => randomUUID();
  const names = {
    customer: unique("Fictional Customer"),
    project: unique("Fictional Project"),
    proposal: unique("Fictional Proposal"),
    feature: unique("Fictional Feature"),
    activity: unique("Fictional Activity"),
    milestone: unique("Fictional Milestone"),
    schedule: unique("Fictional Stream"),
    release: unique("Fictional Release"),
    person: unique("Fictional Person"),
    hire: unique("Fictional Hire"),
    team: unique("Fictional Team"),
    list: unique("Fictional List"),
    peopleColumn: unique("Fictional Column"),
    featuresColumn: unique("Fictional Score"),
    account: unique("Fictional Account"),
    role: unique("Fictional Role"),
  };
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
    .values({ id: ids.customer, name: names.customer });
  await connection
    .insert(projects)
    .values({ id: ids.project, name: names.project });
  await connection.insert(proposals).values({
    id: ids.proposal,
    name: names.proposal,
    statusId: await builtInChoice(connection, "proposal-statuses"),
  });
  await connection.insert(features).values({
    id: ids.feature,
    name: names.feature,
    statusId: await builtInChoice(connection, "feature-statuses", "planned"),
  });
  await connection.insert(activities).values({
    id: ids.activity,
    projectId: ids.project,
    name: names.activity,
    statusId: await builtInChoice(connection, "feature-statuses", "planned"),
  });
  await connection.insert(milestones).values({
    id: ids.milestone,
    projectId: ids.project,
    name: names.milestone,
    date: "2027-03-01",
  });
  await connection.insert(releaseStreams).values({
    id: ids.schedule,
    name: names.schedule,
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
    name: names.release,
    firstCycle: "2027-01-01",
    lastCycle: "2027-01-01",
  });
  await insertPeople(connection, [
    {
      id: ids.person,
      preferredName: names.person,
      employeeId: unique("E-KEY"),
      positionId: testPosition,
      startDate: "2020-01-01",
    },
  ]);
  await connection.insert(plannedHires).values({
    id: ids.hire,
    name: names.hire,
    requisition: unique("REQ-KEY"),
    positionId: testPosition,
    stateId: await builtInChoice(connection, "hiring-states", "open"),
  });
  await connection
    .insert(featureTeams)
    .values({ id: ids.team, name: names.team });
  await connection.insert(lists).values({ id: ids.list, name: names.list });
  await connection.insert(fields).values([
    {
      id: ids.peopleColumn,
      tableName: "people",
      name: names.peopleColumn,
      listId: ids.list,
    },
    {
      id: ids.featuresColumn,
      tableName: "features",
      name: names.featuresColumn,
      type: "number",
      visibility: "general",
    },
  ]);
  const accountId = randomUUID();
  await connection.insert(users).values({
    id: accountId,
    name: names.account,
    email: `${randomUUID()}@example.test`,
  });
  const roleId = randomUUID();
  await connection.insert(roles).values({ id: roleId, name: names.role });
  const anyOf =
    (...needed: Permission[]) =>
    (granted: readonly Permission[]) =>
      needed.some((permission) => granted.includes(permission));
  const plan = anyOf("plan:view");
  const administration = anyOf("administration:view");
  // Each comes before what it belongs to, so the cases can be removed in order.
  return [
    {
      kind: "milestone",
      id: ids.milestone,
      name: names.milestone,
      table: milestones,
      seenBy: plan,
    },
    {
      kind: "activity",
      id: ids.activity,
      name: names.activity,
      table: activities,
      seenBy: anyOf("features:view"),
    },
    {
      kind: "customer",
      id: ids.customer,
      name: names.customer,
      table: customers,
      seenBy: plan,
    },
    {
      kind: "project",
      id: ids.project,
      name: names.project,
      table: projects,
      seenBy: plan,
    },
    {
      kind: "proposal",
      id: ids.proposal,
      name: names.proposal,
      table: proposals,
      seenBy: plan,
    },
    {
      kind: "feature",
      id: ids.feature,
      name: names.feature,
      table: features,
      seenBy: anyOf("features:view"),
    },
    {
      kind: "release",
      id: ids.release,
      name: names.release,
      table: releases,
      seenBy: anyOf("features:view"),
    },
    {
      kind: "schedule",
      id: ids.schedule,
      name: names.schedule,
      table: releaseStreams,
      seenBy: anyOf("features:view", "configuration:view"),
    },
    {
      kind: "person",
      id: ids.person,
      name: names.person,
      table: people,
      seenBy: anyOf("people:view"),
    },
    {
      kind: "hire",
      id: ids.hire,
      name: names.hire,
      table: plannedHires,
      seenBy: anyOf("people:view"),
    },
    {
      kind: "team",
      id: ids.team,
      name: names.team,
      table: featureTeams,
      seenBy: (granted) =>
        granted.includes("people:view") &&
        granted.includes("feature-teams:view"),
    },
    {
      kind: "column",
      id: ids.peopleColumn,
      name: names.peopleColumn,
      table: fields,
      seenBy: anyOf("people:view"),
      found: { table: "people" },
    },
    {
      kind: "column",
      id: ids.featuresColumn,
      name: names.featuresColumn,
      table: fields,
      seenBy: anyOf("features:view"),
      found: { table: "features" },
    },
    {
      kind: "list",
      id: ids.list,
      name: names.list,
      table: lists,
      seenBy: anyOf("configuration:view"),
    },
    {
      kind: "account",
      id: accountId,
      name: names.account,
      table: users,
      seenBy: administration,
    },
    {
      kind: "role",
      id: roleId,
      name: names.role,
      table: roles,
      seenBy: administration,
    },
  ];
}
