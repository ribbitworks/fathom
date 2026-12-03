// SPDX-License-Identifier: Apache-2.0

// UI tests of a generated password's dialog: it asks before closing until the password is copied.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";

test.use({
  storageState: signedInAs("fathomAdministrator"),
  permissions: ["clipboard-read", "clipboard-write"],
});

test("asks before Esc closes a generated password not yet copied", async ({
  page,
}) => {
  // Given a password reset, answered here so the account keeps its own
  await page.route(/\/api\/accounts\/[^/]+\/password$/u, (route) =>
    route.fulfill({ json: { password: "fictional words" } }),
  );
  await page.goto("/accounts");
  await page
    .getByRole("button", { name: "Actions for Team Member" })
    .first()
    .click();
  await page.getByRole("menuitem", { name: "Reset password…" }).click();
  await page.getByRole("button", { name: "Reset password" }).click();
  const dialog = page.getByRole("dialog", { name: "Password for Team Member" });
  await expect(dialog.getByRole("button", { name: "Copy" })).toBeFocused();

  // When Esc is pressed, it asks, and another Esc closes only the question
  await page.keyboard.press("Escape");
  const question = page.getByRole("dialog", {
    name: "Discard the generated password?",
  });
  // Fully shown, as one closed by the Esc that opened it never is.
  await expect(question).toHaveCSS("opacity", "1");
  await page.keyboard.press("Escape");
  await expect(question).toBeHidden();
  await expect(dialog).toBeVisible();

  // When it asks again, and Keep open is chosen
  await page.keyboard.press("Escape");
  await question.getByRole("button", { name: "Keep open" }).click();

  // Then the password is still shown, and closes without asking once copied
  await expect(question).toBeHidden();
  await dialog.getByRole("button", { name: "Copy" }).click();
  await expect(dialog.getByRole("button", { name: "Copied" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(question).toBeHidden();
});
