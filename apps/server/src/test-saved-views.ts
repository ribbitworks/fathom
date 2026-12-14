// SPDX-License-Identifier: Apache-2.0

// Shared setup for the saved views integration tests: a test app, and helpers that save, change,
// share and remove views through the routes.

import {
  builtInColumnNames,
  type ListedView,
  type Permission,
  type SavedView,
  type ViewScope,
  type ViewTable,
} from "@fathom/shared";
import { expect } from "vitest";
import { findStartingRole } from "./data/roles.ts";
import { startTestApp, type TestApp } from "./test-app.ts";

export let test: TestApp;

export async function startViewTests(): Promise<void> {
  test = await startTestApp();
}

export async function closeViewTests(): Promise<void> {
  await test.close();
}

export interface Saved {
  view: SavedView;
  changeSetId: string | null;
}

export const viewsOf = async (cookie: string) =>
  (await test.request(cookie, "GET", "/api/views/people")).json<SavedView[]>();

export const save = (
  cookie: string,
  name: string,
  definition: unknown,
  scope: ViewScope = "personal",
) =>
  test.request(cookie, "POST", "/api/views/people", {
    name,
    scope,
    definition,
  });

export const share = (cookie: string, name: string, definition: unknown) =>
  save(cookie, name, definition, "shared");

export const change = (cookie: string, id: string, body: object) =>
  test.request(cookie, "PUT", `/api/views/people/${id}`, body);

export const remove = (cookie: string, id: string) =>
  test.request(cookie, "DELETE", `/api/views/people/${id}`);

export const demote = async (id: string) => {
  const accounts = await test.signedIn("administrator");
  const response = await test.request(
    accounts.cookie,
    "PATCH",
    `/api/accounts/${id}`,
    { roleId: await findStartingRole(test.connection, "feature-lead") },
  );
  expect(response.statusCode).toBe(200);
};

export const notSharer =
  "Only someone who may share views on its table can share a view they saved, or stop sharing it";
export const notSharedViewMaker =
  "Only someone who may share views on this table can save a shared view";
export const sharers: readonly string[] = [
  "engineering-director",
  "workforce-administrator",
];

export const undo = (cookie: string, changeSetId: string | null) =>
  test.request(cookie, "POST", `/api/undo/${String(changeSetId)}`, {});

export const onTable = (table: ViewTable) => ({
  path: `/api/views/${table}`,
  list: async (cookie: string) =>
    (await test.request(cookie, "GET", `/api/views/${table}`)).json<
      ListedView[]
    >(),
  save: (
    cookie: string,
    name: string,
    definition: unknown,
    scope: ViewScope = "personal",
  ) =>
    test.request(cookie, "POST", `/api/views/${table}`, {
      name,
      scope,
      definition,
    }),
  change: (cookie: string, id: string, body: object) =>
    test.request(cookie, "PUT", `/api/views/${table}/${id}`, body),
  remove: (cookie: string, id: string) =>
    test.request(cookie, "DELETE", `/api/views/${table}/${id}`),
});

export const features = onTable("features");
export const capacityViews = onTable("capacity");
export const accounts = onTable("accounts");
export const chart = onTable("org-chart");

export const nameOf = (key: string) => String(builtInColumnNames.get(key));

// Opens Capacity, which needs Personal data, and so may group its people by manager only with
// Confidential data too.
export const capacityReader: Permission[] = [
  "allocations:view",
  "feature-teams:view",
  "people:view",
  "personal:view",
];
