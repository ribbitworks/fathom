// SPDX-License-Identifier: Apache-2.0

// UI tests of submitting a change someone else changed meanwhile: the question showing both values,
// Submit turned off with its reason until one is kept, kept from the keyboard, submitting the
// value kept, and focus back on the top bar's Private once the question is left. Each run renames
// to names of its own, and submits only that person's draft.

import type { Browser, Page } from "@playwright/test";
import { expect, keepViewsInBrowser, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { contrastOf } from "./test-contrast.ts";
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

// The Workforce Administrator's private rename of someone with no draft, and the Engineering
// Director's rename of them since, published and approved, since a waiting draft would hold the
// private rename; then the test, then any draft left taken back.
async function withClash(
  page: Page,
  browser: Browser,
  test: (names: { id: string; mine: string; theirs: string }) => Promise<void>,
) {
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
    await ok(
      send(director, "POST", "/api/drafts/approval", { people: [person.id] }),
    );
    await test({ id: person.id, mine, theirs });
  } finally {
    await send(page, "POST", "/api/unpublished/discard", personOnly(person.id));
    await discardDraft(page, person.id);
    await directorContext.close();
  }
}

test("asks which name to keep of a person someone else renamed since, and publishes the one kept", async ({
  page,
  browser,
}) => {
  // Given the Workforce Administrator's private rename of someone with no draft, and the
  // Engineering Director's rename of them since, approved
  await withClash(page, browser, async ({ id, mine, theirs }) => {
    // When Submit for approval… is chosen in the person's row menu
    await page.goto(`/people?search=${encodeURIComponent(mine)}`);
    const grid = page.getByRole("grid", { name: "People" });
    await grid.getByRole("gridcell").filter({ hasText: mine }).first().hover();
    await grid
      .getByRole("button", { name: `Actions for ${mine}`, exact: true })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Submit for approval…" }).click();

    // Then a question shows both names, with Submit turned off and why
    const dialog = page.getByRole("dialog", { name: "Submit 1 change?" });
    await expect(dialog).toContainText(
      /Someone else also changed .+'s Name\./u,
    );
    const sides = dialog.getByRole("radiogroup", { name: /^Name of /u });
    await expect(sides).toContainText(mine);
    await expect(sides).toContainText("Private");
    await expect(sides).toContainText(theirs);
    await expect(sides).toContainText("Live");
    const publish = dialog.getByRole("button", { name: "Submit 1 change" });
    await expect(publish).toBeDisabled();
    await expect(publish).toHaveAccessibleDescription(
      "Choose which Name to keep first",
    );
    // Its reason, wider than it is, leaves Cancel beside it
    const cancel = dialog.getByRole("button", { name: "Cancel" });
    const [left, right] = [
      await cancel.boundingBox(),
      await publish.boundingBox(),
    ];
    expect(
      Number(right?.x) - Number(left?.x) - Number(left?.width),
    ).toBeLessThanOrEqual(12);

    // When the user's own name is kept from the keyboard
    await sides.getByRole("radio").first().focus();
    await page.keyboard.press("Space");

    // Then its private ring still stands out from the fill marking it chosen
    await expect(sides.locator("[class*=chosen]")).toHaveCount(1);
    const ring = sides
      .locator("[class*=chosen] [class*=privateMark] [class*=statusDot]")
      .first();
    const fill = page.locator(".mantine-SegmentedControl-indicator").last();
    expect(
      await contrastOf(ring, "border-top-color", fill),
    ).toBeGreaterThanOrEqual(3);

    // Then Submit turns on, and submits the name kept
    await expect(publish).toBeEnabled();
    await publish.click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText("Submitted 1 change.").last()).toBeVisible();
    const after = (await send(page, "GET", "/api/people")).body as {
      people: PersonRow[];
    };
    expect(after.people.find((one) => one.id === id)?.preferredName).toBe(mine);
  });
});

test("puts focus back on Private in the top bar once the question is left", async ({
  page,
  browser,
}) => {
  // Given the Workforce Administrator's private rename of someone the Engineering Director renamed
  // since, approved
  await withClash(page, browser, async () => {
    await page.reload();
    const privately = page.getByRole("button", {
      name: /^Private \(\d+\)$/u,
    });

    for (const leave of ["Escape", "Cancel", "Close"] as const) {
      // When the question is opened from the top bar's Private menu, then left
      await privately.click();
      await page
        .getByRole("menuitem", { name: /^Submit .* for approval…$/u })
        .click();
      const dialog = page.getByRole("dialog", {
        name: /^Submit \d+ changes?\?$/u,
      });
      await expect(dialog).toBeVisible();
      if (leave === "Escape") await page.keyboard.press("Escape");
      else await dialog.getByRole("button", { name: leave }).click();

      // Then focus is back on Private
      await expect(dialog).toBeHidden();
      await expect(privately).toBeFocused();
    }
  });
});

test("puts focus back on the Drafts page's Submit once the question is left", async ({
  page,
  browser,
}) => {
  // Given the Workforce Administrator's private rename of someone the Engineering Director renamed
  // since, approved, ticked on the Drafts page
  await withClash(page, browser, async ({ mine }) => {
    await page.goto("/drafts?tab=unpublished");
    await page
      .getByRole("row")
      .filter({ hasText: mine })
      .getByRole("checkbox")
      .check();
    const publish = page.getByRole("button", { name: "Submit 1 change…" });

    // When the question is opened from Submit, then left
    await publish.click();
    const dialog = page.getByRole("dialog", { name: "Submit 1 change?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();

    // Then focus is back on Submit
    await expect(dialog).toBeHidden();
    await expect(publish).toBeFocused();
  });
});
