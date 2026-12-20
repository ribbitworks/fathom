// SPDX-License-Identifier: Apache-2.0

// UI test of discarding a submitted draft from a row's menu: it asks first, Cancel and Esc leave the
// draft and send nothing, and Discard takes the draft away at once, saying so with Undo, which puts
// it back; a private change over a submitted draft of one's own asks too, and goes with it, while one
// over a draft only someone else submitted goes alone, without asking. Each run renames someone to a
// name of its own, and takes its draft back afterwards.

import type { Browser, Page } from "@playwright/test";
import {
  expect,
  keepViewsInBrowser,
  undoneAfterEach,
  test,
} from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  answeredAt,
  answeredUnder,
  changesSent,
  draftOfPerson,
  ok,
  type PersonRow,
  personOnly,
  send,
} from "./test-requests.ts";

test.use({ storageState: signedInAs("engineeringOperationsManager") });

const { sendAfter } = undoneAfterEach();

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
  sendAfter("DELETE", `/api/people/${id}/draft`);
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
  const discarded = answeredAt(page, `/api/people/${id}/draft`, "DELETE");
  await question.getByRole("button", { name: "Discard" }).click();
  await expect(
    page.getByText(`Discarded the draft of ${renamed}.`),
  ).toBeVisible();
  await expect(grid.getByText(renamed)).toHaveCount(0);
  expect(sent).toEqual([`DELETE /api/people/${id}/draft`]);
  // The server is read once it has answered, as the page shows the change before it does
  expect((await discarded).ok()).toBe(true);
  expect(await draftOfPerson(page, id)).toBeUndefined();

  // And Undo puts the waiting draft back
  const undone = answeredUnder(page, "/api/undo/");
  await page.getByRole("button", { name: "Undo" }).click();
  expect((await undone).ok()).toBe(true);
  expect(await draftOfPerson(page, id)).toMatchObject({ state: "waiting" });
});

test("asks before discarding a private change over a submitted draft, taking both away", async ({
  page,
}) => {
  // Given a person whose rename waits for approval, renamed again privately
  const { id, renamed } = await waitingRename(page);
  const changedAgain = `${renamed} Private`;
  sendAfter("DELETE", `/api/people/${id}/draft`);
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
  expect((await discarded).ok()).toBe(true);
  expect(await draftOfPerson(page, id)).toBeUndefined();
});

// The Engineering Director, in a browser of their own, while the test given runs.
async function asDirector(
  browser: Browser,
  test: (director: Page) => Promise<void>,
) {
  const context = await browser.newContext({
    storageState: signedInAs("engineeringDirector"),
  });
  await keepViewsInBrowser(context);
  try {
    const director = await context.newPage();
    await test(director);
  } finally {
    await context.close();
  }
}

test("discards a private change over a draft only someone else submitted alone, without asking", async ({
  page,
  browser,
}) => {
  await asDirector(browser, async (director) => {
    // Given the Engineering Director's submitted rename, renamed again privately
    const { id, renamed } = await waitingRename(director);
    const changedAgain = `${renamed} Private`;
    await page.goto("/people");
    try {
      await ok(
        send(page, "PATCH", `/api/people/${id}`, {
          preferredName: changedAgain,
        }),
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
        .getByRole("button", {
          name: `Actions for ${changedAgain}`,
          exact: true,
        })
        .first()
        .click();
      await expect(
        page.getByRole("menuitem", { name: "Discard draft…" }),
      ).toHaveCount(0);
      const discarded = answeredAt(page, `/api/people/${id}/draft`, "DELETE");
      await page
        .getByRole("menuitem", { name: "Discard private change" })
        .click();

      // Then nothing asks, and the row shows the submitted rename, still waiting
      await expect(page.getByRole("dialog")).toHaveCount(0);
      await expect(
        grid.getByRole("gridcell").filter({ hasText: renamed }).first(),
      ).toBeVisible();
      await expect(grid.getByText(changedAgain)).toHaveCount(0);
      expect(sent).toEqual([`DELETE /api/people/${id}/draft`]);
      expect((await discarded).ok()).toBe(true);
      expect(await draftOfPerson(page, id)).toMatchObject({
        state: "waiting",
      });
    } finally {
      await send(director, "DELETE", `/api/people/${id}/draft`);
    }
  });
});
