// SPDX-License-Identifier: Apache-2.0

// Tests that the plan's pages and private pages show what a save answers with, reading their data no
// more, with the server's responses simulated.

import { screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  changeSetId,
  chooseFrom,
  customer,
  customerId,
  featurePlan,
  later,
  open,
  openPage,
  plan,
  rowMenu,
  saved,
} from "./test-projects-page.tsx";
import {
  followUps,
  nameField,
  pageAnswers,
  pageId,
  pagePath,
  row,
} from "./test-private-pages.ts";
import {
  recordCell,
  featureDraft,
  renderApp,
  serverAnswers,
  confirmDiscard,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const readsOf = (fetch: ReturnType<typeof serverAnswers>, path: string) =>
  fetch.mock.calls.filter(
    ([url, init]) => url === path && (init?.method ?? "GET") === "GET",
  ).length;

const typeInCell = async (id: string, columnKey: string) => {
  act(() => {
    recordCell(id, columnKey)?.focus();
  });
  await userEvent.keyboard("As typed{Enter}");
};

describe("a save on the plan's pages", () => {
  it("shows the plan it answers with, reading it no more, on Projects", async () => {
    const answered = plan({
      customers: [customer({ name: "As the server saved it" })],
    });
    const { fetch } = await openPage("/projects?tab=customers", plan(), {
      [`PUT /api/customers/${customerId}`]: saved(() => answered),
    });
    const before = readsOf(fetch, "/api/projects");

    await typeInCell(customerId, "name");

    expect(await screen.findByText("As the server saved it")).toBeDefined();
    expect(readsOf(fetch, "/api/projects")).toBe(before);
  });

  it("shows the plan it answers with, reading it no more, on Features", async () => {
    const { fetch } = await open(featurePlan(), {
      [`PUT /api/features/${later.id}`]: saved(() =>
        featurePlan({
          features: [{ ...later, name: "As the server saved it" }],
        }),
      ),
    });
    const before = readsOf(fetch, "/api/projects");

    await typeInCell(later.id, "name");

    expect(await screen.findByText("As the server saved it")).toBeDefined();
    expect(readsOf(fetch, "/api/projects")).toBe(before);
  });
});

describe("a change to a plan record's draft from its row's menu", () => {
  const drafted = (state: "waiting" | "rejected") => ({
    ...later,
    draft: featureDraft({ action: "changed", state }),
  });

  it.each([
    ["Remove feature", later, `DELETE /api/features/${later.id}`],
    [
      "Discard draft…",
      drafted("waiting"),
      `DELETE /api/records/feature/${later.id}/draft`,
    ],
    [
      "Resubmit",
      drafted("rejected"),
      `DELETE /api/records/feature/${later.id}/draft/rejection`,
    ],
  ])(
    "shows the plan %s answers with, reading it no more",
    async (item, start, request) => {
      const { fetch } = await open(featurePlan({ features: [start] }), {
        [request]: saved(() =>
          featurePlan({
            features: [{ ...later, name: "As the server saved it" }],
          }),
        ),
      });
      const before = readsOf(fetch, "/api/projects");

      await chooseFrom(await rowMenu(later.name), item);
      if (item === "Discard draft…") await confirmDiscard();

      expect(await screen.findByText("As the server saved it")).toBeDefined();
      expect(readsOf(fetch, "/api/projects")).toBe(before);
    },
  );
});

describe("a save on a private page", () => {
  it("shows the page it answers with, reading it no more", async () => {
    const fetch = serverAnswers({
      ...pageAnswers(followUps([row("r1", "Check offline conflicts")])),
      [`PATCH ${pagePath}/rows/r1`]: () =>
        Response.json({
          page: followUps([row("r1", "As the server saved it")]),
          changeSetId,
        }),
    });
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid", { name: "Follow-ups" });
    const before = readsOf(fetch, pagePath);

    await typeInCell("r1", nameField);

    expect(await screen.findByText("As the server saved it")).toBeDefined();
    expect(readsOf(fetch, pagePath)).toBe(before);
  });
});
