// SPDX-License-Identifier: Apache-2.0

// UI tests of pasting rows into a table: they are saved together, so one the server refuses keeps
// every other row of the paste from being saved, and each row it refuses shows why.

import type { Locator } from "@playwright/test";

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { answeredAt, personWhere } from "./test-requests.ts";

// The page's own classes a paste is made of, which the UI tests' types, made for Node, don't name.
declare const DataTransfer: new () => {
  setData: (format: string, data: string) => void;
};
declare const ClipboardEvent: new (
  type: string,
  init: { clipboardData: unknown; bubbles: boolean },
) => unknown;

async function pasteInto(cell: Locator, rows: readonly string[]) {
  await cell.focus();
  await cell.evaluate(
    (target: { dispatchEvent: (event: unknown) => boolean }, text) => {
      const data = new DataTransfer();
      data.setData("text/plain", text);
      target.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true }),
      );
    },
    rows.join("\n"),
  );
}

test.describe("as the Product Manager", () => {
  test.use({ storageState: signedInAs("productManager") });

  test("saves none of the pasted customers when the server refuses one of them", async ({
    page,
  }) => {
    // Given Customers on Projects, and a customer added elsewhere since the page was shown
    await page.goto("/projects?tab=customers");
    const count = page.getByRole("status").filter({ hasText: /customers?$/ });
    const counted = await count.innerText();
    expect(counted).toMatch(/^\d+ customers?$/);
    const stamp = String(Date.now());
    const named = (name: string) => `Fictional ${name} ${stamp}`;
    const [first, taken, last] = [
      named("Alder"),
      named("Birch"),
      named("Cedar"),
    ];
    const elsewhere = await page.context().newPage();
    await elsewhere.goto("/projects?tab=customers");
    await elsewhere.getByRole("button", { name: "New customer" }).click();
    const panel = elsewhere.getByRole("region", { name: "New customer" });
    await panel.getByRole("textbox", { name: "Name" }).fill(taken);
    await elsewhere.keyboard.press("Enter");
    await expect(elsewhere.getByRole("grid").getByText(taken)).toBeVisible();
    await elsewhere.close();

    // When three rows, the middle one named as that customer, are pasted into the empty row
    await pasteInto(page.locator("#cell-new-0-name"), [first, taken, last]);

    // Then the server's refusal is shown, and once the page is loaded again only the customer added
    // elsewhere is saved
    await expect(
      page.getByText("Another customer has that name."),
    ).toBeVisible();
    await page.reload();
    await expect(count).toHaveText(
      `${String(Number.parseInt(counted, 10) + 1)} customers`,
    );
    const grid = page.getByRole("grid");
    await expect(grid.getByText(taken)).toBeVisible();
    await expect(grid.getByText(first)).toHaveCount(0);
    await expect(grid.getByText(last)).toHaveCount(0);
  });
});

test.describe("as the Engineering Operations Manager", () => {
  test.use({ storageState: signedInAs("engineeringOperationsManager") });

  test("names under each pasted person the server's reason for refusing them, though the reasons differ", async ({
    page,
  }) => {
    // Given two people to paste into People, whom the server will find refused for different
    // reasons: the first given an ID someone has, the second ending before they start
    await page.goto("/people");
    const { employeeId: taken } = await personWhere(page, () => true);
    const [first, second] = ["EMP-FICTIONAL-ALDER", "EMP-FICTIONAL-BIRCH"];
    await page.route("**/api/people", async (route) => {
      const sent = route.request().postDataJSON() as {
        people?: Record<string, unknown>[];
      } | null;
      const [alder, birch] = sent?.people ?? [];
      if (route.request().method() !== "POST" || !alder || !birch) {
        await route.continue();
        return;
      }
      await route.continue({
        postData: {
          people: [
            { ...alder, employeeId: taken },
            { ...birch, startDate: "2026-05-01", endDate: "2026-01-01" },
          ],
        },
      });
    });
    await page.getByRole("grid", { name: "People" }).hover();
    await page.mouse.wheel(0, 100_000);

    // When both are pasted into the empty row, with the Grade the seed's draft requires
    const hasReportsToSite = Array<string>(10).fill("");
    const across = (name: string, id: string) =>
      [name, id, "Software Engineer", ...hasReportsToSite, "M2"].join("\t");
    const answered = answeredAt(page, "/api/people");
    await pasteInto(page.locator("#cell-new-0-preferredName"), [
      across("Fictional Alder", first),
      across("Fictional Birch", second),
    ]);
    expect((await answered).status()).toBe(409);

    // Then each row shows its own reason
    const row = (name: string) =>
      page.getByRole("row").filter({ hasText: name });
    await expect(row("Fictional Alder")).toContainText(
      "Someone already has that ID.",
    );
    await expect(row("Fictional Birch")).toContainText(
      "The end date can't be before the start date.",
    );
  });
});
