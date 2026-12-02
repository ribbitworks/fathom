// SPDX-License-Identifier: Apache-2.0

// UI tests of publishing a change someone else changed meanwhile: the question showing both values,
// Publish turned off with its reason until one is kept, kept from the keyboard, and publishing the
// value kept. Each run renames to names of its own, and publishes only that person's draft.

import type { Page } from "@playwright/test";
import { expect, keepViewsInBrowser, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

interface PersonRow {
  id: string;
  preferredName: string;
  draft?: unknown;
}

// The changes to one person, as publishing and discarding ask for them.
const personOnly = (id: string) => ({
  drafts: {
    people: [id],
    plannedHires: [],
    featureTeams: [],
    lists: [],
    choices: [],
    orders: [],
    columns: [],
    records: [],
  },
});

const ok = async (sent: Promise<{ ok: boolean; body: unknown }>) => {
  const answer = await sent;
  expect(answer.ok, JSON.stringify(answer.body)).toBe(true);
};

// The person's draft taken back, by one who changed it, published, so the next run starts from the
// person as they are live.
async function discardDraft(page: Page, id: string) {
  await send(page, "DELETE", `/api/people/${id}/draft`);
  await send(page, "POST", "/api/unpublished/publish", personOnly(id));
}

test("asks which name to keep of a person someone else renamed since, and publishes the one kept", async ({
  page,
  browser,
}) => {
  // Given the Workforce Administrator's private rename of someone with no draft, and the
  // Engineering Director's rename of them since, published
  await page.goto("/people");
  const { people } = (await send(page, "GET", "/api/people")).body as {
    people: PersonRow[];
  };
  const person = people.find(
    (one) => one.draft === undefined && one.preferredName !== "Max Munk",
  ) as PersonRow;
  const run = Date.now().toString(36);
  const mine = `${person.preferredName} Mine ${run}`;
  const theirs = `${person.preferredName} Theirs ${run}`;
  const directorContext = await browser.newContext({
    storageState: signedInAs("engineeringDirector"),
  });
  await keepViewsInBrowser(directorContext);
  const director = await directorContext.newPage();
  await director.goto("/people");
  try {
    await ok(
      send(page, "PATCH", `/api/people/${person.id}`, { preferredName: mine }),
    );
    await ok(
      send(director, "PATCH", `/api/people/${person.id}`, {
        preferredName: theirs,
      }),
    );
    await ok(
      send(director, "POST", "/api/unpublished/publish", personOnly(person.id)),
    );

    // When Publish draft… is chosen in the person's row menu
    await page.goto(`/people?search=${encodeURIComponent(mine)}`);
    const grid = page.getByRole("grid", { name: "People" });
    await grid.getByRole("gridcell").filter({ hasText: mine }).first().hover();
    await grid
      .getByRole("button", { name: `Actions for ${mine}`, exact: true })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Publish draft…" }).click();

    // Then a question shows both names, with Publish turned off and why
    const dialog = page.getByRole("dialog", { name: "Publish 1 change?" });
    await expect(dialog).toContainText(
      "Engineering Director changed 1 of these values since.",
    );
    const sides = dialog.getByRole("radiogroup", { name: /^Name of /u });
    await expect(sides).toContainText(mine);
    await expect(sides).toContainText("Unpublished");
    await expect(sides).toContainText(theirs);
    await expect(sides).toContainText("Engineering Director, waiting");
    const publish = dialog.getByRole("button", { name: "Publish 1 change" });
    await expect(publish).toBeDisabled();
    await expect(publish).toHaveAccessibleDescription(
      "Choose which Name to keep first",
    );

    // When the user's own name is kept from the keyboard
    await sides.getByRole("radio").first().focus();
    await page.keyboard.press("Space");

    // Then Publish turns on, and publishes the name kept
    await expect(publish).toBeEnabled();
    await publish.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Published 1 change.").last()).toBeVisible();
    const after = (await send(page, "GET", "/api/people")).body as {
      people: PersonRow[];
    };
    expect(
      after.people.find((one) => one.id === person.id)?.preferredName,
    ).toBe(mine);
  } finally {
    await send(page, "POST", "/api/unpublished/discard", personOnly(person.id));
    await discardDraft(director, person.id);
    await directorContext.close();
  }
});
