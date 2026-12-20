// SPDX-License-Identifier: Apache-2.0

// UI tests of where focus goes after a discard: the choice beside an added one, or the title of a
// list's panel, where the control that asked went with the draft, or a feature team's ⋯, which stays;
// and after a team is added or renamed on the Org chart. Each test leaves no change behind.

import type { Locator, Page } from "@playwright/test";
import { draftKey, draftsAskedOf } from "@fathom/shared";
import { expect, test } from "./test-fixtures.ts";
import { signedInAs } from "./test-accounts.ts";
import {
  ok,
  send,
  settleChangesSince,
  unpublishedKeys,
} from "./test-requests.ts";
import { openRowDetails } from "./test-details.ts";

test.use({ storageState: signedInAs("engineeringDirector") });

let noted = new Set<string>();

test.beforeEach(async ({ page }) => {
  await page.goto("/lists");
  noted = await unpublishedKeys(page);
});

test.afterEach(async ({ page }) => {
  expect(await settleChangesSince(page, noted, "discard")).toBe(true);
});

interface ListRow {
  id: string;
  name: string;
  retired: boolean;
  builtIn?: string | null;
  draft?: unknown;
  orderDraft?: unknown;
  choices: { id: string; label: string; retired: boolean; draft?: unknown }[];
}

// A live list of several choices with no draft.
async function undraftedList(page: Page): Promise<ListRow> {
  const { lists } = (await send(page, "GET", "/api/lists")).body as {
    lists: ListRow[];
  };
  const list = lists.find(
    (one) =>
      one.draft === undefined &&
      one.orderDraft === undefined &&
      !one.retired &&
      (one.builtIn ?? null) === null &&
      one.choices.length > 1 &&
      one.choices.every((choice) => !choice.retired && !("draft" in choice)),
  );
  if (list === undefined) throw new Error("Every list has a draft");
  return list;
}

const submit = (page: Page, key: string) =>
  ok(
    send(page, "POST", "/api/unpublished/publish", {
      drafts: draftsAskedOf([key]),
    }),
  );

// Chooses the discard, answering its question where the draft is submitted.
async function discard(page: Page, control: Locator, submitted: boolean) {
  await control.click();
  if (!submitted) return;
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Discard", exact: true })
    .click();
}

for (const submitted of [false, true]) {
  const which = submitted ? "submitted" : "private";

  test(`selects the choice beside an added one, its ${which} draft discarded`, async ({
    page,
  }) => {
    // Given a choice added to a list
    const list = await undraftedList(page);
    const name = `Added ${Date.now().toString(36)}`;
    const added = await send(page, "POST", `/api/lists/${list.id}/choices`, {
      choices: [{ label: name, description: "" }],
    });
    expect(added.ok, JSON.stringify(added.body)).toBe(true);
    const { choices } = added.body as { choices: { id: string }[] };
    const id = choices[0]?.id as string;
    try {
      if (submitted) await submit(page, draftKey("list-item", id));
      await page.goto(`/lists/${list.id}`);

      // When its draft is discarded from its ⋯
      const more = page.getByRole("button", { name: `Actions for ${name}` });
      await more.click();
      await discard(
        page,
        page.getByRole("menuitem", { name: /^Discard/u }),
        submitted,
      );

      // Then it goes, and focus is on the choice that was before it
      await expect(more).toHaveCount(0);
      await expect(
        page.locator(`#choice-${list.choices.at(-1)?.id as string}`),
      ).toBeFocused();
    } finally {
      await send(page, "DELETE", `/api/lists/${list.id}/choices/${id}/draft`);
    }
  });

  test(`focuses the list's title once its ${which} new order is discarded`, async ({
    page,
  }) => {
    // Given a list whose choices were reordered
    const list = await undraftedList(page);
    await ok(
      send(
        page,
        "PUT",
        `/api/lists/${list.id}/choices/${list.choices[0]?.id as string}/position`,
        { after: list.choices[1]?.id },
      ),
    );
    try {
      if (submitted) await submit(page, draftKey("choice-order", list.id));
      await page.goto(`/lists/${list.id}`);

      // When the new order is discarded from the list's ⋯
      const more = page.getByRole("button", { name: `Drafts of ${list.name}` });
      await more.click();
      await discard(
        page,
        page.getByRole("menuitem", { name: /^Discard new order/u }),
        submitted,
      );

      // Then the ⋯ goes, and focus stays in the list's panel
      await expect(more).toHaveCount(0);
      await expect(
        page.getByRole("heading", { name: list.name, exact: true }),
      ).toBeFocused();
    } finally {
      await send(page, "DELETE", `/api/lists/${list.id}/order/draft`);
    }
  });

  test(`keeps focus on a feature team's ⋯ once its ${which} draft is discarded`, async ({
    page,
  }) => {
    // Given a feature team renamed
    const { teams } = (await send(page, "GET", "/api/feature-teams")).body as {
      teams: { id: string; name: string; draft?: unknown }[];
    };
    // Not the teams the test of opening details chooses, so a failure here leaves them as seeded.
    const team = teams.find(
      (one) =>
        one.draft === undefined &&
        !["Identity", "Data pipeline"].includes(one.name),
    );
    if (team === undefined) throw new Error("Every feature team has a draft");
    const name = `${team.name} ${Date.now().toString(36)}`;
    await ok(send(page, "PATCH", `/api/feature-teams/${team.id}`, { name }));
    try {
      if (submitted) await submit(page, draftKey("feature-team", team.id));
      await page.goto("/org-chart?teams=feature");
      await page
        .getByRole("button", { name: "Feature teams", exact: true })
        .click();
      await page.getByRole("menuitem", { name }).click();

      // When its draft is discarded from its details' ⋯
      await page
        .getByRole("region", { name })
        .getByRole("button", { name: `Actions for ${name}` })
        .click();
      await discard(
        page,
        page.getByRole("menuitem", { name: /^Discard/u }),
        submitted,
      );

      // Then the team takes its name back, and focus is on the ⋯ that asked, which stays
      await expect(
        page.getByRole("heading", { name: team.name, exact: true }),
      ).toBeVisible();
      await expect(
        page
          .getByRole("region", { name: team.name })
          .getByRole("button", { name: `Actions for ${team.name}` }),
      ).toBeFocused();
    } finally {
      await send(page, "DELETE", `/api/feature-teams/${team.id}/draft`);
    }
  });
}

test("focuses a feature team's details once it is added", async ({ page }) => {
  // Given New feature team, opened from the Feature teams menu
  const name = `Added ${Date.now().toString(36)}`;
  await page.goto("/org-chart?teams=feature");
  await page
    .getByRole("button", { name: "Feature teams", exact: true })
    .click();
  await page.getByRole("menuitem", { name: "New feature team" }).click();

  // When it is named and added
  const form = page.getByRole("region", { name: "New feature team" });
  await form.getByRole("textbox", { name: "Name" }).fill(name);
  await form.getByRole("button", { name: "Add", exact: true }).click();

  // Then its details open, focused
  await expect(page.getByRole("heading", { name, level: 2 })).toBeFocused();
});

test("keeps focus on a team's name on its card once renamed", async ({
  page,
}) => {
  // Given a manager's team on the Org chart
  await page.goto("/org-chart");
  const rename = page.getByRole("button", { name: /^Rename /u }).first();
  const card = page
    .locator(".react-flow__node")
    .filter({ has: rename })
    .first();
  const id = (await card.getAttribute("data-id")) as string;
  const onCard = page.locator(`.react-flow__node[data-id="${id}"]`);

  // When its team is given another name
  const name = `Renamed ${Date.now().toString(36)}`;
  await onCard.getByRole("button", { name: /^Rename /u }).click();
  await page.getByRole("textbox", { name: "Team name" }).fill(name);
  await page.keyboard.press("Enter");

  // Then focus is on the new name
  await expect(
    onCard.getByRole("button", { name: `Rename ${name}` }),
  ).toBeFocused();
});

test("focuses a feature team's details once opened, and what opened them once closed", async ({
  page,
}) => {
  // Given the Feature teams menu
  await page.goto("/org-chart?teams=feature");
  const menu = page.getByRole("button", { name: "Feature teams", exact: true });

  // When one team is chosen, then another, Then each one's details take focus
  for (const name of ["Identity", "Data pipeline"]) {
    await menu.click();
    await page.getByRole("menuitem", { name }).click();
    await expect(
      page.getByRole("heading", { name, exact: true }),
    ).toBeFocused();
  }

  // And Esc closes them, with focus back on the menu's button
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("heading", { name: "Data pipeline", exact: true }),
  ).toHaveCount(0);
  await expect(menu).toBeFocused();

  // And Esc in the menu leaves focus on its button
  await menu.click();
  await expect(page.getByRole("menuitem", { name: "Identity" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
});

test.describe("as the Product Manager", () => {
  test.use({ storageState: signedInAs("productManager") });

  for (const submitted of [false, true]) {
    const which = submitted ? "submitted" : "private";

    test(`keeps focus in a cycle's details once its release's ${which} draft is discarded`, async ({
      page,
    }) => {
      // Given a release renamed, shown on its cycle
      const { streams } = (await send(page, "GET", "/api/release-streams"))
        .body as {
        streams: {
          id: string;
          releases: {
            id: string;
            name: string;
            firstCycle: string;
            lastCycle: string;
          }[];
        }[];
      };
      const stream = streams.find(({ releases }) =>
        releases.some(({ name }) => name === "Lantern 2"),
      );
      const release = stream?.releases.find(({ name }) => name === "Lantern 2");
      if (stream === undefined || release === undefined)
        throw new Error("No release is named Lantern 2");
      const name = `Lantern ${Date.now().toString(36)}`;
      await ok(
        send(
          page,
          "PUT",
          `/api/release-streams/${stream.id}/releases/${release.id}`,
          {
            name,
            firstCycle: release.firstCycle,
            lastCycle: release.lastCycle,
          },
        ),
      );
      try {
        if (submitted) await submit(page, draftKey("release", release.id));
        await page.goto("/releases?tab=cycles");
        const row = page.getByRole("row").filter({ hasText: name }).first();
        await openRowDetails(row);
        const panel = page.locator("[data-panel-frame]");

        // When the draft is discarded from the ⋯ in the cycle's details
        const more = panel.getByRole("button", { name: /^Actions for/u });
        await more.click();
        await discard(
          page,
          page.getByRole("menuitem", { name: /^Discard/u }),
          submitted,
        );

        // Then the ⋯ goes, and focus is on the details' title
        await expect(more).toHaveCount(0);
        await expect(
          panel.getByRole("heading", { level: 2 }).first(),
        ).toBeFocused();
      } finally {
        await send(page, "DELETE", `/api/records/release/${release.id}/draft`);
      }
    });
  }
});
