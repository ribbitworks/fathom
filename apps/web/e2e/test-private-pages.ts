// SPDX-License-Identifier: Apache-2.0

// What the UI tests of a page under Mine share: making a page, removed once the test ends.

import type { Page } from "@playwright/test";

import { expect, type UndoAfter } from "./test-fixtures.ts";
import { send } from "./test-requests.ts";

const notFound = 404;

// Removes a page of the user's own once the test ends, checked, since a page is no draft for the
// settling to find, and one the test removed itself is already gone.
export const removedOnceDone = (undoAfter: UndoAfter, id: string) => {
  undoAfter(async (page) => {
    const path = `/api/private-pages/${id}`;
    const answer = await send(page, "DELETE", path);
    expect
      .soft(answer.ok || answer.status === notFound, JSON.stringify(answer))
      .toBe(true);
  });
};

// A page of the user's own with the columns given, made through the API and opened, answering its
// ID and its columns' IDs.
export async function openNewPage(
  page: Page,
  undoAfter: UndoAfter,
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
  removedOnceDone(undoAfter, id);
  await page.goto(`/mine/${id}`);
  await expect(page.getByRole("grid", { name })).toBeVisible();
  return { id, columnIds: added.map((column) => column.id) };
}
