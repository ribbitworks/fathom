// SPDX-License-Identifier: Apache-2.0

// UI tests of leaving a note being written: Cancel, the close button and the Org chart's controls ask
// before dropping it.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { changesSent, personWhere } from "./test-requests.ts";

test.describe("a feature's note", () => {
  test.use({ storageState: signedInAs("productManager") });

  test("asks before Cancel or the close button drops a note being written, and saves nothing on Discard", async ({
    page,
  }) => {
    // Given a note being written in a feature's empty Notes cell
    await page.goto("/features");
    await page
      .getByRole("textbox", { name: "Search features" })
      .fill("Report Builder");
    const changes = changesSent(page);
    const cell = page.locator('[id^="cell-"][id$="-note"]').first();
    await cell.dblclick();
    const panel = page.getByRole("region", { name: "Notes" });
    const editor = panel.getByRole("textbox", { name: "Note" });
    await editor.fill("Fictional words");

    // When it's cancelled, and kept
    await panel.getByRole("button", { name: "Cancel" }).click();
    const question = page.getByRole("dialog", {
      name: "Discard changes to the note?",
    });
    await question.getByRole("button", { name: "Keep writing" }).click();

    // Then what was written is still there, with focus back on Cancel
    await expect(question).toHaveCount(0);
    await expect(editor).toHaveText("Fictional words");
    await expect(panel.getByRole("button", { name: "Cancel" })).toBeFocused();

    // And once it's closed and discarded, the note closes with nothing saved, and focus on its cell
    await panel.getByRole("button", { name: "Close note" }).click();
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(panel).toHaveCount(0);
    await expect(cell).toBeFocused();
    expect(changes).toEqual([]);
  });
});

test.describe("a person's note beside the Org chart", () => {
  test.use({ storageState: signedInAs("engineeringDirector") });

  test("asks before another way of drawing the chart drops a note being written", async ({
    page,
  }) => {
    // Given a note being written in Max Munk's details beside the Org chart
    const person = await personWhere(
      page,
      (each) => each.preferredName === "Max Munk",
    );
    await page.goto(`/org-chart?open=${person.employeeId}`);
    await page.getByRole("button", { name: "Open Onboarding" }).press("Enter");
    const panel = page.getByRole("region", { name: /Onboarding/u });
    const editor = panel.getByRole("textbox", { name: "Note" });
    await editor.fill("Fictional words");
    const feature = page
      .getByRole("radiogroup", { name: "Teams drawn" })
      .getByText("Feature teams");
    const question = page.getByRole("dialog", {
      name: "Discard changes to the note?",
    });

    // When feature teams are chosen, and the note kept
    await feature.click();
    await question.getByRole("button", { name: "Keep writing" }).click();

    // Then the note is still being written, on the reporting chart
    await expect(question).toHaveCount(0);
    await expect(editor).toHaveText("Fictional words");
    await expect(page).not.toHaveURL(/teams=feature/u);

    // And once they are chosen again and the note discarded, the chart draws feature teams
    await feature.click();
    await question.getByRole("button", { name: "Discard" }).click();
    await expect(page).toHaveURL(/teams=feature/u);
    await expect(panel).toHaveCount(0);
  });
});
