// SPDX-License-Identifier: Apache-2.0

// UI test of discarding a submitted draft from a row's menu: it asks first, Cancel and Esc leave the
// draft and send nothing, and Discard takes the draft away at once, saying so with Undo, which puts
// it back; a private change over a submitted draft is discarded alone, without asking. Each run
// renames someone to a name of its own, and takes its draft back afterwards.

import type { Page } from "@playwright/test";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent, send } from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

interface PersonRow {
  id: string;
  preferredName: string;
  draft?: unknown;
}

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

    // When Discard draft… is chosen, Then it asks, offering Undo, so its line says nothing more
    await chooseDiscard();
    await expect(question).toContainText("The draft is discarded.");
    await expect(question).not.toContainText("This cannot be undone.");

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

    // And Undo puts the waiting draft back
    await page.getByRole("button", { name: "Undo" }).click();
    await expect.poll(drafted).toMatchObject({ state: "waiting" });
  } finally {
    await send(page, "DELETE", `/api/people/${id}/draft`);
  }
});

test("discards only a private change over a submitted draft, without asking", async ({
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

    // When Discard private change is chosen in its row's menu
    await grid
      .getByRole("gridcell")
      .filter({ hasText: changedAgain })
      .first()
      .hover();
    await grid
      .getByRole("button", { name: `Actions for ${changedAgain}`, exact: true })
      .first()
      .click();
    await page
      .getByRole("menuitem", { name: "Discard private change" })
      .click();

    // Then nothing asks, the private name goes, and the submitted rename still waits
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(grid.getByText(changedAgain)).toHaveCount(0);
    await expect(
      grid.getByRole("gridcell").filter({ hasText: renamed }).first(),
    ).toBeVisible();
    expect(sent).toEqual([`DELETE /api/people/${id}/draft`]);
    const shown = async () =>
      (
        (await send(page, "GET", "/api/people")).body as { people: PersonRow[] }
      ).people.find((one) => one.id === id);
    await expect.poll(shown).toMatchObject({
      preferredName: renamed,
      draft: { state: "waiting" },
    });
  } finally {
    await send(page, "DELETE", `/api/people/${id}/draft`);
    await send(page, "DELETE", `/api/people/${id}/draft`);
  }
});
