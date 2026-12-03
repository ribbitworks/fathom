// SPDX-License-Identifier: Apache-2.0

// Shared setup for the integration tests of the columns added to the plan's tables: a test app
// with the users they act as, and helpers that add and approve columns and features through the
// routes.

import { listItems, lists } from "@fathom/db";
import type { AddedPlan, Feature, Field, ProjectPlan } from "@fathom/shared";
import { startingRoles } from "@fathom/shared";
import { randomUUID } from "node:crypto";
import { expect } from "vitest";
import { addingOne, startTestApp, type TestApp, unique } from "./test-app.ts";

export let test: TestApp;
export let editor: { id: string; cookie: string };
export let columnApprover: { id: string; cookie: string };
export let planner: { id: string; cookie: string };
export let planApprover: { id: string; cookie: string };
export let viewer: { id: string; cookie: string };

export async function startPlanColumnTests(): Promise<void> {
  test = await startTestApp();
  // Edits features and configuration, so makes the lists its columns draw on.
  editor = await test.signedIn([
    ...startingRoles["workforce-administrator"].permissions,
    "features:edit",
  ]);
  columnApprover = await test.signedIn("engineering-director");
  planner = await test.signedIn("product-manager");
  planApprover = await test.signedIn("project-manager");
  viewer = await test.signedIn(["plan:view", "features:view"]);
}

export async function closePlanColumnTests(): Promise<void> {
  await test.close();
}

export type FieldBody = Record<string, unknown>;

export const addColumn = (body: FieldBody, cookie = editor.cookie) =>
  test.request(cookie, "POST", "/api/features/columns", {
    name: unique("Fictional Column"),
    ...body,
  });

export async function addList(visibility = "general") {
  const listId = randomUUID();
  await test.connection
    .insert(lists)
    .values({ id: listId, name: unique("Fictional List"), visibility });
  const choices = [randomUUID(), randomUUID()];
  await test.connection.insert(listItems).values(
    choices.map((id, position) => ({
      id,
      listId,
      label: unique("Fictional Choice"),
      position,
    })),
  );
  return { listId, choices };
}

export async function approveColumn(id: string) {
  const response = await test.request(
    columnApprover.cookie,
    "POST",
    "/api/drafts/approval",
    { columns: [id] },
  );
  expect(response.statusCode).toBe(200);
}

export async function liveColumn(body: FieldBody = {}) {
  const { listId, choices } = await addList();
  const response = await addColumn({ listId, ...body });
  expect(response.statusCode).toBe(201);
  const { field } = response.json<{ field: Field }>();
  await approveColumn(field.id);
  return { field, choices, listId };
}

export async function addLive(body: FieldBody) {
  const { field } = (await addColumn(body)).json<{ field: Field }>();
  await approveColumn(field.id);
  return field;
}

export const features = async (cookie = planner.cookie) =>
  (await test.request(cookie, "GET", "/api/projects")).json<ProjectPlan>()
    .features;

export const shown = async (id: string, cookie?: string) =>
  (await features(cookie)).find((feature) => feature.id === id) as Feature;

export async function draftFeature(body: FieldBody = {}) {
  const response = await test.request(
    planner.cookie,
    "POST",
    "/api/features",
    addingOne({ name: unique("Fictional Feature"), ...body }),
  );
  expect(response.statusCode).toBe(201);
  const { plan, ids } = response.json<AddedPlan>();
  return plan.features.find((feature) => feature.id === ids[0]) as Feature;
}

export const approveFeature = (id: string) =>
  test.request(planApprover.cookie, "POST", "/api/drafts/approval", {
    records: [{ type: "feature", id }],
  });

export async function liveFeature(body: FieldBody = {}) {
  const feature = await draftFeature(body);
  expect((await approveFeature(feature.id)).statusCode).toBe(200);
  return feature;
}

export const change = (feature: Feature, body: FieldBody) =>
  test.request(planner.cookie, "PUT", `/api/features/${feature.id}`, {
    name: feature.name,
    ...body,
  });

export const columns = async (cookie = planner.cookie) =>
  (await test.request(cookie, "GET", "/api/projects")).json<ProjectPlan>()
    .featureColumns;

// The tables of the Projects page, each taking added columns.
export type ProjectsPageTable =
  "proposals" | "projects" | "customers" | "milestones";

export type ProjectsPageRecord =
  | ProjectPlan["projects"][number]
  | ProjectPlan["projects"][number]["milestones"][number]
  | ProjectPlan["proposals"][number]
  | ProjectPlan["customers"][number];

// A table's records, milestones being sent within their projects.
export const recordsOn = (
  plan: ProjectPlan,
  table: ProjectsPageTable,
): readonly ProjectsPageRecord[] =>
  table === "milestones"
    ? plan.projects.flatMap(({ milestones }) => milestones)
    : // The table is always one of those above.
      // eslint-disable-next-line security/detect-object-injection
      plan[table];

// Where a record is changed and removed, a milestone within its project.
export const recordUrl = (
  table: ProjectsPageTable,
  record: ProjectsPageRecord,
) =>
  "projectId" in record
    ? `/api/projects/${record.projectId}/milestones/${record.id}`
    : `/api/${table}/${record.id}`;

// The body adding a record of a table with a name and what else is given, a milestone to a live
// project of its own.
export async function newRecordOn(
  table: ProjectsPageTable,
  body: FieldBody = {},
) {
  const named = { name: unique("Fictional Record"), ...body };
  if (table !== "milestones") return addingOne(named);
  const projectId = await draftRecordOn("projects");
  const approved = await test.request(
    planApprover.cookie,
    "POST",
    "/api/drafts/approval",
    { records: [{ type: "project", id: projectId }] },
  );
  expect(approved.statusCode, approved.body).toBe(200);
  return addingOne({ projectId, date: "2030-01-01", ...named });
}

// Drafts a record of a table, and answers with its identifier.
export async function draftRecordOn(
  table: ProjectsPageTable,
  body?: FieldBody,
): Promise<string> {
  const response = await test.request(
    planner.cookie,
    "POST",
    `/api/${table}`,
    await newRecordOn(table, body),
  );
  expect(response.statusCode, response.body).toBe(201);
  return String(response.json<AddedPlan>().ids[0]);
}
