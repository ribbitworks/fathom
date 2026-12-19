// SPDX-License-Identifier: Apache-2.0

// UI tests of submitting a change someone else changed meanwhile: the question showing both values,
// Submit turned off with its reason until one is kept, kept from the keyboard, submitting the
// value kept, and focus back on the Drafts page's Submit once the question is left. Each run renames
// to names of its own, and submits only that person's draft.

import type { Person } from "@fathom/shared";
import type { Browser, Page } from "@playwright/test";
import { expect, keepViewsInBrowser, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { contrastOf } from "./test-contrast.ts";
import { ok, type PersonRow, personOnly, send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

type ManagedRow = PersonRow &
  Pick<Person, "isManager" | "manager" | "managerFrom" | "comingManager">;

// The person's draft taken back, by one who changed it, which a discard does for everyone at once,
// so the next run starts from the person as they are live.
async function discardDraft(page: Page, id: string) {
  await send(page, "DELETE", `/api/people/${id}/draft`);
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
      "First choose which to keep for Name",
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

    for (const leave of ["Escape", "Cancel", "Close"] as const) {
      // When the question is opened from Submit, then left
      await publish.click();
      const dialog = page.getByRole("dialog", { name: "Submit 1 change?" });
      await expect(dialog).toBeVisible();
      if (leave === "Escape") await page.keyboard.press("Escape");
      else await dialog.getByRole("button", { name: leave }).click();

      // Then focus is back on Submit
      await expect(dialog).toBeHidden();
      await expect(publish).toBeFocused();
    }
  });
});

test("asks once about a manager and the day they start, and keeps both", async ({
  page,
  browser,
}) => {
  // Given the Workforce Administrator's manager for someone from the day their live one started, and
  // the Engineering Director's from a later day, approved
  await page.goto("/people");
  const read = async () =>
    (
      (await send(page, "GET", "/api/people")).body as {
        people: ManagedRow[];
      }
    ).people;
  const people = await read();
  const managers = people.filter(
    (one) => one.isManager && one.draft === undefined,
  );
  const person = people.find(
    (one) =>
      one.draft === undefined &&
      !one.isManager &&
      one.manager !== null &&
      one.comingManager === undefined &&
      (one.managerFrom ?? "2026") < "2026",
  ) as ManagedRow;
  const [mine, theirs] = managers.filter(
    ({ id }) => id !== person.manager?.id,
  ) as [ManagedRow, ManagedRow];
  const chosen = (
    manager: ManagedRow,
    managerFrom: ManagedRow["managerFrom"],
  ) => ({
    managerId: manager.id,
    managerFrom,
  });
  const path = `/api/people/${person.id}`;
  const directorContext = await browser.newContext({
    storageState: signedInAs("engineeringDirector"),
  });
  await keepViewsInBrowser(directorContext);
  const director = await directorContext.newPage();
  await director.goto("/people");
  const approved = async (body: object) => {
    await ok(send(director, "PATCH", path, body));
    await ok(
      send(director, "POST", "/api/unpublished/publish", personOnly(person.id)),
    );
    await ok(
      send(director, "POST", "/api/drafts/approval", { people: [person.id] }),
    );
  };
  try {
    await ok(send(page, "PATCH", path, chosen(mine, person.managerFrom)));
    await approved(chosen(theirs, "2026-02-01"));

    // When it is submitted from the person's row menu
    await page.goto(
      `/people?search=${encodeURIComponent(person.preferredName)}`,
    );
    const grid = page.getByRole("grid", { name: "People" });
    await grid
      .getByRole("gridcell")
      .filter({ hasText: person.preferredName })
      .first()
      .hover();
    await grid
      .getByRole("button", {
        name: `Actions for ${person.preferredName}`,
        exact: true,
      })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Submit for approval…" }).click();

    // Then one question has each side's manager with their day, none of it cut
    const dialog = page.getByRole("dialog", { name: "Submit 1 change?" });
    const sides = dialog.getByRole("radiogroup");
    await expect(sides).toHaveCount(1);
    await expect(sides).toContainText(`${theirs.preferredName} on Feb 1, 2026`);
    await expect(sides).toContainText(`${mine.preferredName} on `);
    for (const side of await sides.locator("[title]").all()) {
      await expect(side).toHaveCSS("white-space", "normal");
    }

    // When the other side is kept
    await sides.getByRole("radio").last().focus();
    await page.keyboard.press("Space");
    await dialog.getByRole("button", { name: "Submit 1 change" }).click();
    await expect(dialog).toBeHidden();

    // Then nothing of the Workforce Administrator's is left
    const after = (await read()).find(({ id }) => id === person.id);
    expect(after).toMatchObject({
      manager: { id: theirs.id },
      managerFrom: "2026-02-01",
    });
    expect(after?.draft).toBeUndefined();
  } finally {
    await send(page, "POST", "/api/unpublished/discard", personOnly(person.id));
    await directorContext.close();
  }
});
