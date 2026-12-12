// SPDX-License-Identifier: Apache-2.0

// What the UI tests of a page under Mine share: making a page, and removing the page a test made.

import type { Page } from "@playwright/test";

import { expect, test } from "./test-fixtures.ts";
import { send } from "./test-requests.ts";

interface MadePage {
  pageId?: string;
}

// The page a test makes, removed after each test so no run leaves one behind.
export function removedAfterEach(): MadePage {
  const made: MadePage = {};
  test.afterEach(async ({ page }) => {
    const { pageId } = made;
    delete made.pageId;
    if (pageId === undefined) return;
    const path = `/api/private-pages/${pageId}`;
    const answer = await send(page, "DELETE", path);
    expect
      .soft(answer.ok, `${path}: ${JSON.stringify(answer.body)}`)
      .toBe(true);
  });
  return made;
}

// A page of the user's own with the columns given, made through the API and opened, answering its
// ID and its columns' IDs.
export async function openNewPage(
  page: Page,
  made: MadePage,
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
  made.pageId = id;
  await page.goto(`/mine/${id}`);
  await expect(page.getByRole("grid", { name })).toBeVisible();
  return { id, columnIds: added.map((column) => column.id) };
}
