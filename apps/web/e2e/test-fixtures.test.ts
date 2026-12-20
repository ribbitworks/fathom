// SPDX-License-Identifier: Apache-2.0

// UI tests of the test every UI test runs in: a view a page saves never reaches the server, so no
// test opens a page on a view an earlier one left; and what a test changed is undone even after it
// times out, the undos it asked for and the drafts it made alike, so the tests after it start from
// what it changed undone.

import { expect, undoneAfterEach, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { openNewPage } from "./test-private-pages.ts";
import { lastViewPaths, ok, send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

test("keeps a changed view from the account's last views on the server", async ({
  page,
}) => {
  // Given People, searched
  await page.goto("/people");
  const saved = page.waitForRequest(
    (request) =>
      request.method() === "PUT" &&
      new URL(request.url()).pathname === `${lastViewPaths}people`,
  );
  await page.getByRole("textbox", { name: "Search people" }).fill("Richter");

  // When the page saves the view
  await saved;

  // Then the server keeps no view of People for the account
  const kept = await send(page, "GET", "/api/last-views");
  expect(kept.ok).toBe(true);
  expect(kept.body).not.toHaveProperty("people");
});

test.describe("a change's undo, asked for", () => {
  test.use({ storageState: signedInAs("engineeringDirector") });
  test.describe.configure({ mode: "serial" });

  const { sendAfter } = undoneAfterEach();

  interface ListRow {
    id: string;
    name: string;
    description: string;
    visibility: string;
    retired: boolean;
    builtIn?: string | null;
    draft?: unknown;
    orderDraft?: unknown;
  }

  let changed: ListRow | undefined;
  let madePage: string | undefined;

  test("undoes a test's changes once it times out", async ({ page }) => {
    // Its timeout is what's tested.
    test.info().expectedStatus = "timedOut";
    test.setTimeout(10_000);

    // Given a page of the account's own, its removal asked for
    ({ id: madePage } = await openNewPage(
      page,
      sendAfter,
      `Fictional undone ${Date.now().toString(36)}`,
      [{ name: "Name", type: "text" }],
    ));

    // And a list changed, with no undo asked for
    await page.goto("/lists");
    const { lists } = (await send(page, "GET", "/api/lists")).body as {
      lists: ListRow[];
    };
    changed = lists.find(
      (one) =>
        one.draft === undefined &&
        one.orderDraft === undefined &&
        !one.retired &&
        (one.builtIn ?? null) === null,
    );
    if (changed === undefined) throw new Error("Every list has a draft");
    await ok(
      send(page, "PUT", `/api/lists/${changed.id}`, {
        name: changed.name,
        description: `Changed ${Date.now().toString(36)}`,
        visibility: changed.visibility,
      }),
    );

    // When the test runs out of time
    await new Promise(() => undefined);
  });

  test("starts with the changes undone", async ({ page }) => {
    // Given the page and the list the test before made and changed
    expect([madePage, changed]).not.toContain(undefined);

    // When the lists are read
    await page.goto("/lists");
    const { lists } = (await send(page, "GET", "/api/lists")).body as {
      lists: ListRow[];
    };

    // Then that list has no draft
    expect(lists.find(({ id }) => id === changed?.id)?.draft).toBeUndefined();

    // And the page is gone
    const pages = (await send(page, "GET", "/api/private-pages")).body as {
      id: string;
    }[];
    expect(pages.map(({ id }) => id)).not.toContain(madePage);
  });
});
