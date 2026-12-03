// SPDX-License-Identifier: Apache-2.0

// UI tests of an added column on Releases: added through New column, then given a value in a
// release's details, which the table shows.

import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import { send } from "./test-requests.ts";

test.use({ storageState: signedInAs("productManager") });

// What a test drafted, discarded after it: the release's draft first, since it uses the column's.
const drafted: string[] = [];
test.afterEach(async ({ page }) => {
  for (const path of drafted.splice(0).reverse()) {
    const answer = await send(page, "DELETE", path);
    expect
      .soft(answer.ok, `${path}: ${JSON.stringify(answer.body)}`)
      .toBe(true);
  }
});

test("adds a column to Releases, and takes a value in it in a release's details", async ({
  page,
}) => {
  // Given the Product Manager on Releases
  await page.goto("/releases");
  const grid = page.getByRole("grid", { name: "Releases" });
  await expect(grid).toBeVisible();
  const name = `Fictional Theme ${String(Date.now()).slice(-5)}`;

  // When a column is added through New column
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByLabel("Name").fill(name);
  const added = page.waitForResponse("**/api/releases/columns");
  await dialog.getByRole("button", { name: "Add column" }).click();
  const { field } = (await (await added).json()) as { field: { id: string } };
  drafted.push(`/api/releases/columns/${field.id}/draft`);
  await expect(dialog).toHaveCount(0);
  await expect(grid.getByRole("columnheader", { name })).toBeVisible();

  // And a release is given a value in it, in its details
  await page.getByRole("gridcell", { name: "Lantern 3" }).first().hover();
  await page.getByRole("button", { name: "Show details of Lantern 3" }).click();
  const panel = page.getByRole("region", { name: "Lantern 3" });
  await panel.getByRole("button", { name: `Change ${name}` }).click();
  const saved = page.waitForResponse("**/releases/*/values");
  await panel.getByRole("textbox", { name }).fill("Quieter alerts");
  await page.keyboard.press("Enter");
  const { stream } = (await (await saved).json()) as {
    stream: { releases: { id: string; name: string }[] };
  };
  const release = stream.releases.find((one) => one.name === "Lantern 3");
  drafted.push(`/api/records/release/${String(release?.id)}/draft`);

  // Then its details and the table show it
  await expect(panel).toContainText("Quieter alerts");
  await expect(grid).toContainText("Quieter alerts");
});

test("keeps New release open as a link's form closes, and makes one release however often Enter is pressed", async ({
  page,
}) => {
  // Given a Web link column and a Text column on Releases
  await page.goto("/releases");
  await expect(page.getByRole("grid", { name: "Releases" })).toBeVisible();
  const ending = String(Date.now()).slice(-5);
  const add = async (name: string, type: string) => {
    const { body } = await send(page, "POST", "/api/releases/columns", {
      name,
      type,
      visibility: "general",
    });
    const { field } = body as { field: { id: string } };
    drafted.push(`/api/releases/columns/${field.id}/draft`);
    return name;
  };
  const spec = await add(`Fictional Spec ${ending}`, "link");
  const theme = await add(`Fictional Theme ${ending}`, "text");
  await page.reload();
  await page.getByRole("button", { name: "New release" }).click();
  const dialog = page.getByRole("dialog", { name: "New release" });
  await dialog.getByLabel("Schedule").click();
  await page.getByRole("option", { name: "Field Apps" }).click();

  // When the main button is pressed straight after choosing a cycle, with no name
  await dialog.getByLabel("First cycle").click();
  await page.getByRole("option").last().click();
  await dialog.getByRole("button", { name: "Make release" }).click();

  // Then the name is refused, with focus, and no list opens over the dialog
  await expect(dialog.getByLabel("Name")).toBeFocused();
  await expect(page.getByRole("option")).toHaveCount(0);
  await dialog.getByLabel("Name").fill(`Lantern ${ending}`);

  // And Esc in a link's form closes only that form
  await dialog.getByRole("button", { name: `Change ${spec}` }).click();
  const address = page.getByRole("textbox", { name: "Address" });
  await address.fill("example.com");
  await address.press("Escape");
  await expect(address).toHaveCount(0);
  await expect(dialog.getByRole("textbox", { name: "Name" })).toHaveValue(
    `Lantern ${ending}`,
  );

  // And Enter pressed twice makes one release, with the value typed
  const sent: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().endsWith("/releases")) {
      sent.push(request.url());
    }
  });
  const made = page.waitForResponse("**/release-streams/*/releases");
  const box = dialog.getByRole("textbox", { name: theme });
  await box.fill("Louder alerts");
  await box.press("Enter");
  await box.press("Enter").catch(() => undefined);
  const answer = (await (await made).json()) as {
    stream: { releases: { id: string; texts?: Record<string, string> }[] };
  };
  const held = answer.stream.releases.find(({ texts }) =>
    Object.values(texts ?? {}).includes("Louder alerts"),
  );
  drafted.push(`/api/records/release/${String(held?.id)}/draft`);
  await expect(dialog).toHaveCount(0);
  expect(sent).toHaveLength(1);
});

test("adds a column to Schedules, and takes a value in it in a schedule's details", async ({
  page,
}) => {
  // Given the Product Manager on Schedules
  await page.goto("/releases?tab=schedules");
  const grid = page.getByRole("grid", { name: "Schedules" });
  await expect(grid).toBeVisible();
  const name = `Fictional Audience ${String(Date.now()).slice(-5)}`;

  // When a column is added through New column
  await page.getByRole("button", { name: "New column" }).click();
  const dialog = page.getByRole("dialog", { name: "New column" });
  await dialog.getByLabel("Name").fill(name);
  const added = page.waitForResponse("**/api/schedules/columns");
  await dialog.getByRole("button", { name: "Add column" }).click();
  const { field } = (await (await added).json()) as { field: { id: string } };
  drafted.push(`/api/schedules/columns/${field.id}/draft`);
  await expect(grid.getByRole("columnheader", { name })).toBeVisible();

  // And a schedule is given a value in it, in its details
  await page.getByRole("gridcell", { name: "Field Apps" }).first().hover();
  await page
    .getByRole("button", { name: "Show details of Field Apps" })
    .first()
    .click();
  const panel = page.getByRole("region", { name: "Field Apps" });
  await panel.getByRole("button", { name: `Change ${name}` }).click();
  const saved = page.waitForResponse("**/release-streams/*/values");
  await panel.getByRole("textbox", { name }).fill("Site crews");
  await page.keyboard.press("Enter");
  const { stream } = (await (await saved).json()) as { stream: { id: string } };
  drafted.push(`/api/records/release-stream/${stream.id}/draft`);

  // Then its details and the table show it
  await expect(panel).toContainText("Site crews");
  await expect(grid).toContainText("Site crews");

  // And New schedule refuses no name, with focus there, then adds one with its value by Enter
  await page.getByRole("button", { name: "New schedule" }).click();
  const form = page.getByRole("dialog", { name: "New schedule" });
  await form.getByRole("button", { name: "Add schedule" }).click();
  const box = form.getByRole("textbox", { name: "Name" });
  await expect(box).toBeFocused();
  const schedule = `Fictional ${name.slice(-5)}`;
  await box.fill(schedule);
  const made = page.waitForResponse("**/api/release-streams");
  await form.getByRole("textbox", { name }).fill("Office staff");
  await page.keyboard.press("Enter");
  const answer = (await (await made).json()) as {
    stream: { id: string; texts: Record<string, string> };
  };
  drafted.push(`/api/records/release-stream/${answer.stream.id}/draft`);
  expect(answer.stream.texts).toEqual({ [field.id]: "Office staff" });
  await expect(form).toHaveCount(0);

  // And Enter in its name renames it
  const renamed = page.getByRole("region", { name: schedule });
  await renamed.getByRole("button", { name: "Change Schedule" }).click();
  const rename = page.getByRole("dialog", { name: `Rename ${schedule}` });
  await rename.getByRole("textbox", { name: "Name" }).fill(`${schedule} B`);
  await page.keyboard.press("Enter");
  await expect(rename).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: `${schedule} B` }),
  ).toBeVisible();
});
