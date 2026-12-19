// SPDX-License-Identifier: Apache-2.0

// UI test of discarding a submitted draft from a row's menu: it asks first, Cancel and Esc leave the
// draft and send nothing, and Discard takes the draft away at once, saying so with Undo, which puts
// it back; a private change over a submitted draft asks too, and goes with it. Each run renames
// someone to a name of its own, and takes its draft back afterwards.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  answeredAt,
  changesSent,
  ok,
  type PersonRow,
  personOnly,
  send,
} from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

// Someone with no draft, renamed and submitted, so their draft waits.
async function waitingRename(page: Page) {
  await page.goto("/people");
  const { people } = (await send(page, "GET", "/api/people")).body as {
    people: PersonRow[];
  };
  const person = people.find(
    (one) => one.draft === undefined && one.preferredName !== "Max Munk",
  ) as PersonRow;
  const renamed = `${person.preferredName} Discarded ${Date.now().toString(36)}`;
  await ok(
    send(page, "PATCH", `/api/people/${person.id}`, {
      preferredName: renamed,
    }),
  );
  await ok(
    send(page, "POST", "/api/unpublished/publish", personOnly(person.id)),
  );
  return { id: person.id, renamed };
}

test("asks before discarding a submitted draft, then takes it away at once, with Undo", async ({
  page,
}) => {
  // Given a person whose rename waits for approval
  const { id, renamed } = await waitingRename(page);
  try {
    await page.goto(`/people?search=${encodeURIComponent(renamed)}`);
    const grid = page.getByRole("grid", { name: "People" });
    const chooseDiscard = async () => {
      await grid
        .getByRole("gridcell")
        .filter({ hasText: renamed })
        .first()
        .hover();
      await grid
        .getByRole("button", { name: `Actions for ${renamed}`, exact: true })
        .first()
        .click();
      await page.getByRole("menuitem", { name: "Discard draft…" }).click();
    };
    const sent = changesSent(page);
    const question = page.getByRole("dialog", {
      name: `Discard the draft of ${renamed}?`,
    });

    // When Discard draft… is chosen, Then it asks, offering Undo, so it has no line under its title
    await chooseDiscard();
    await expect(question).toBeVisible();
    await expect(question.locator("p")).toHaveCount(0);

    // When Cancel is chosen, and then Esc, Then the draft stays and nothing is sent
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await chooseDiscard();
    await expect(question).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(question).toBeHidden();
    await expect(
      grid.getByRole("gridcell").filter({ hasText: renamed }).first(),
    ).toBeVisible();
    expect(sent).toEqual([]);

    // When Discard is chosen, Then the draft goes at once, and a notification says so
    await chooseDiscard();
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(
      page.getByText(`Discarded the draft of ${renamed}.`),
    ).toBeVisible();
    await expect(grid.getByText(renamed)).toHaveCount(0);
    expect(sent).toEqual([`DELETE /api/people/${id}/draft`]);
    const drafted = async () =>
      (
        (await send(page, "GET", "/api/people")).body as { people: PersonRow[] }
      ).people.find((one) => one.id === id)?.draft;
    expect(await drafted()).toBeUndefined();

    // And Undo puts the waiting draft back, read once the server has answered, which under load can
    // take longer than a poll waits
    const undone = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname.startsWith("/api/undo/"),
    );
    await page.getByRole("button", { name: "Undo" }).click();
    expect((await undone).ok()).toBe(true);
    expect(await drafted()).toMatchObject({ state: "waiting" });
  } finally {
    await send(page, "DELETE", `/api/people/${id}/draft`);
  }
});

test("asks before discarding a private change over a submitted draft, taking both away", async ({
  page,
}) => {
  // Given a person whose rename waits for approval, renamed again privately
  const { id, renamed } = await waitingRename(page);
  const changedAgain = `${renamed} Private`;
  try {
    await ok(
      send(page, "PATCH", `/api/people/${id}`, { preferredName: changedAgain }),
    );
    await page.goto(`/people?search=${encodeURIComponent(renamed)}`);
    const grid = page.getByRole("grid", { name: "People" });
    const sent = changesSent(page);

    // When Discard draft… is chosen in its row's menu
    await grid
      .getByRole("gridcell")
      .filter({ hasText: changedAgain })
      .first()
      .hover();
    await grid
      .getByRole("button", { name: `Actions for ${changedAgain}`, exact: true })
      .first()
      .click();
    await page.getByRole("menuitem", { name: "Discard draft…" }).click();

    // Then it asks first, and Discard takes away the private change and the submitted rename
    const question = page.getByRole("dialog", {
      name: `Discard the draft of ${changedAgain}?`,
    });
    const discarded = answeredAt(page, `/api/people/${id}/draft`, "DELETE");
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(grid.getByText(renamed)).toHaveCount(0);
    expect(sent).toEqual([`DELETE /api/people/${id}/draft`]);
    // Read once the server has answered, as the row goes before it does
    expect((await discarded).ok()).toBe(true);
    const drafted = async () =>
      (
        (await send(page, "GET", "/api/people")).body as { people: PersonRow[] }
      ).people.find((one) => one.id === id)?.draft;
    expect(await drafted()).toBeUndefined();
  } finally {
    await send(page, "DELETE", `/api/people/${id}/draft`);
  }
});
