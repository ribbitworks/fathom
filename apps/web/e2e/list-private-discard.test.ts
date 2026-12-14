// SPDX-License-Identifier: Apache-2.0

// UI test of discarding one's private change to a list over its submitted draft: it asks first,
// Cancel leaves both and sends nothing, Discard takes both away at once, saying so with Undo,
// which puts the submitted draft back. Each run changes a live list's description, and takes its
// draft back afterwards.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent, listOnly, ok, send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

interface ListRow {
  id: string;
  name: string;
  description: string;
  visibility: string;
  retired: boolean;
  builtIn?: string | null;
  draft?: { state: string; unpublished?: boolean };
  orderDraft?: unknown;
}

const readLists = async (page: Page) =>
  ((await send(page, "GET", "/api/lists")).body as { lists: ListRow[] }).lists;

// A live list with no draft, its description changed and submitted, then changed again privately.
async function privateOverSubmitted(page: Page) {
  await page.goto("/lists");
  const list = (await readLists(page)).find(
    (one) =>
      one.draft === undefined &&
      one.orderDraft === undefined &&
      !one.retired &&
      (one.builtIn ?? null) === null,
  ) as ListRow;
  const describe = (description: string) =>
    ok(
      send(page, "PUT", `/api/lists/${list.id}`, {
        name: list.name,
        description,
        visibility: list.visibility,
      }),
    );
  const run = Date.now().toString(36);
  await describe(`Submitted ${run}`);
  await ok(send(page, "POST", "/api/unpublished/publish", listOnly(list.id)));
  await describe(`Private ${run}`);
  return list;
}

test("asks before discarding a private change to a list over its submitted draft, taking both away, with Undo", async ({
  page,
}) => {
  // Given a list whose submitted draft waits, changed again privately
  const list = await privateOverSubmitted(page);
  const draftOf = async () =>
    (await readLists(page)).find((one) => one.id === list.id)?.draft;
  try {
    await page.goto(`/lists/${list.id}`);
    const sent = changesSent(page);
    const question = page.getByRole("dialog", {
      name: `Discard the draft of ${list.name}?`,
    });
    const chooseDiscard = async () => {
      await page
        .getByRole("button", { name: `Drafts of ${list.name}` })
        .click();
      await page.getByRole("menuitem", { name: "Discard draft…" }).click();
    };

    // When Discard draft… is chosen, then it asks; Cancel leaves both drafts and sends nothing
    await chooseDiscard();
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    expect(sent).toEqual([]);
    expect(await draftOf()).toMatchObject({ unpublished: true });

    // When Discard is chosen, then both go at once, and a notification says so
    await chooseDiscard();
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(
      page.getByText(`Discarded the draft of ${list.name}.`),
    ).toBeVisible();
    expect(sent).toEqual([`DELETE /api/lists/${list.id}/draft`]);
    await expect.poll(draftOf).toBeUndefined();

    // And Undo puts the submitted draft back
    await page.getByRole("button", { name: "Undo" }).click();
    await expect.poll(draftOf).toMatchObject({ state: "waiting" });
  } finally {
    await send(page, "DELETE", `/api/lists/${list.id}/draft`);
  }
});
