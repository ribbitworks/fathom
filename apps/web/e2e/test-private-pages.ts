// SPDX-License-Identifier: Apache-2.0

// What the UI tests of a page under Mine share: making a page, removed once the test ends.

import type { Page } from "@playwright/test";

import { expect, type SendAfter } from "./test-fixtures.ts";
import { send } from "./test-requests.ts";

// A page of the user's own with the columns given, made through the API and opened, answering its
// ID and its columns' IDs.
export async function openNewPage(
  page: Page,
  sendAfter: SendAfter,
  name: string,
  columns: readonly {
    name: string;
    type: "text" | "date" | "effort" | "files";
  }[],
): Promise<{ id: string; columnIds: string[] }> {
  await page.goto("/help");
  const answer = await send(page, "POST", "/api/private-pages", {
    name,
    columns: columns.map((column) => ({ ...column, visibility: "general" })),
  });
  expect(answer.ok, JSON.stringify(answer.body)).toBe(true);
  const { id, columns: added } = (
    answer.body as { page: { id: string; columns: { id: string }[] } }
  ).page;
  sendAfter("DELETE", `/api/private-pages/${id}`);
  await page.goto(`/mine/${id}`);
  await expect(page.getByRole("grid", { name })).toBeVisible();
  return { id, columnIds: added.map((column) => column.id) };
}
