// SPDX-License-Identifier: Apache-2.0

// Steps the UI tests of an added column on People share: adding it through New column, finding a
// person's cell in it, and discarding what a test drafted.

import type { Locator, Page } from "@playwright/test";

import { expect, test } from "./test-fixtures.ts";
import { send } from "./test-requests.ts";

// What a test drafted on People.
interface Made {
  personId?: string;
  fieldId?: string;
}

// What a test drafts, discarded after each test so no run leaves a column behind: the person's
// draft first, since it depends on the column's, and both again where a save the page has already
// shown reaches the server between them.
export function discardedAfterEach(): Made {
  const made: Made = {};
  test.afterEach(async ({ page }) => {
    const { personId, fieldId } = made;
    delete made.personId;
    delete made.fieldId;
    const discard = (path: string) => send(page, "DELETE", path);
    const ofPerson = () => discard(`/api/people/${String(personId)}/draft`);
    if (fieldId === undefined) {
      if (personId !== undefined) expect.soft((await ofPerson()).ok).toBe(true);
      return;
    }
    await expect(async () => {
      if (personId !== undefined) await ofPerson();
      const path = `/api/people/columns/${fieldId}/draft`;
      const answer = await discard(path);
      expect(answer.ok, `${path}: ${JSON.stringify(answer.body)}`).toBe(true);
    }).toPass({ timeout: 10_000 });
  });
  return made;
}

// The column New column's dialog adds, as the server answers, once the dialog has closed.
export async function addedColumn(
  page: Page,
  dialog: Locator,
  made: Made,
): Promise<{
  id: string;
  type: string;
  unit: string | null;
  linkedTable: string | null;
}> {
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/api/people/columns"),
  );
  await dialog.getByRole("button", { name: "Add column" }).click();
  const { field } = (await (await saved).json()) as {
    field: {
      id: string;
      type: string;
      unit: string | null;
      linkedTable: string | null;
    };
  };
  made.fieldId = field.id;
  await expect(dialog).toHaveCount(0);
  return field;
}

// Samuel Richter's cell in a column, found by search and focused.
export async function focusedCell(
  page: Page,
  fieldId: string,
  made: Made,
): Promise<Locator> {
  await page
    .getByRole("textbox", { name: "Search people" })
    .fill("Samuel Richter");
  const cell = page
    .getByRole("row", { name: /^Samuel Richter / })
    .locator(`[id^="cell-"][id$="-${fieldId}"]`);
  made.personId = String(await cell.getAttribute("id"))
    .replace(/^cell-/u, "")
    .replace(`-${fieldId}`, "");
  await cell.focus();
  return cell;
}
