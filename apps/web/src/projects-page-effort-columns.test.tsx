// SPDX-License-Identifier: Apache-2.0

// Tests for Effort columns added to the plan's tables: on Features, shown in the unit chosen, typed,
// added up in Metrics beside the built-in Effort, and drafted with its Live value; and on Proposals,
// shown in the units Projects then reads.

import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { columnsOf, lists, openWith } from "./test-feature-columns.tsx";
import {
  fictionalUser,
  recordCell,
  recordDraft,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";
import {
  answers,
  choices,
  featurePlan,
  first,
  openPage,
  plan,
  proposal,
  proposalId,
  saved,
  sent,
  type Plan,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const reworkId = "10000000-0000-4000-8000-0000000000e1";
const rework = {
  id: reworkId,
  keyNumber: 1,
  name: "Fictional Rework",
  type: "effort" as const,
  listId: null,
  visibility: "general" as const,
  multiple: false,
  required: false,
};
const inUnit = (unit: string) =>
  encodeURIComponent(JSON.stringify({ [reworkId]: unit }));
const featurePath = `PUT /api/features/${first.id}`;

describe("an Effort column on Features", () => {
  const withRework = (more: object = {}) =>
    featurePlan({
      features: [{ ...first, efforts: { [reworkId]: 20 }, ...more }],
      featureColumns: columnsOf([{ ...rework, table: "features" }]),
    });

  it("shows a feature's effort in the unit chosen, and saves an amount typed in it in hours", async () => {
    // Given Fictional Rework shown in person-days
    const start = withRework();
    const { fetch } = await openWith(
      start,
      { [featurePath]: saved(() => start) },
      undefined,
      `/features?units=${inUnit("person-days")}`,
    );
    expect(await screen.findByText("2.5 PD")).not.toBeNull();

    // When 3 person-days are typed in its cell
    act(() => {
      (recordCell(first.id, reworkId) as HTMLElement).focus();
    });
    await userEvent.keyboard("3{Enter}");

    // Then 24 hours are saved in the feature's efforts
    await waitFor(() => {
      expect(sent(fetch, featurePath)).toMatchObject([
        { efforts: { [reworkId]: 24 } },
      ]);
    });
  });

  it("is offered to Metrics' Measure in its unit, which still opens on the built-in Effort", async () => {
    await openWith(
      withRework(),
      {},
      undefined,
      `/features?units=${inUnit("person-days")}&breakdown=${encodeURIComponent(
        JSON.stringify(["statusId"]),
      )}`,
    );
    const metrics = await screen.findByRole("region", { name: "Metrics" });
    expect(
      within(metrics).getByLabelText<HTMLInputElement>("Measure").value,
    ).toBe("Effort (h)");
    await userEvent.click(
      within(metrics).getByRole("combobox", { name: "Measure" }),
    );
    expect(
      (await screen.findAllByRole("option")).map(
        ({ textContent }) => textContent,
      ),
    ).toContain("Fictional Rework (PD)");
  });

  it("shows a drafted effort with its live amount in the Live row under it", async () => {
    await openWith(
      withRework({
        draft: recordDraft({
          changed: [reworkId],
          // A record's draft holds its added columns' live values in their own maps.
          live: { values: {}, efforts: { [reworkId]: 8 } } as never,
        }),
      }),
      {},
      undefined,
      `/features?units=${inUnit("person-days")}`,
    );
    expect(await screen.findByText("2.5 PD")).not.toBeNull();
    const liveRows = [
      ...document.querySelectorAll('tr[aria-hidden="true"]'),
    ].map(({ textContent }) => textContent);
    expect(liveRows.join()).toContain("1 PD");
  });
});

describe("an Effort column on Proposals", () => {
  const withRework = (): Plan =>
    plan({
      proposals: [proposal({ efforts: { [reworkId]: 40 } })],
      proposalColumns: columnsOf([{ ...rework, table: "proposals" }]),
    });

  it("is shown in the unit chosen, once Projects has read the conversions", async () => {
    const { fetch } = await openPage(
      `/projects?tab=proposals&units=${inUnit("person-weeks")}`,
      withRework(),
      { ...answers, "GET /api/lists": lists },
      ["plan:view", "plan:edit", "people:view"],
    );
    expect(await screen.findByText("1 PW")).not.toBeNull();
    expect(recordCell(proposalId, reworkId)?.textContent).toContain("1 PW");
    expect(
      fetch.mock.calls.some(([url]) => url.endsWith("/api/effort-conversions")),
    ).toBe(true);
  });

  const conversionsRead = (fetch: {
    mock: { calls: [string, ...unknown[]][] };
  }) =>
    fetch.mock.calls.some(([url]) => url.endsWith("/api/effort-conversions"));

  it.each([
    ["Customers with no Effort column", "/projects?tab=customers", plan],
    ["the Projects tab", "/projects", withRework],
  ])("isn't read for %s", async (_case, path, start) => {
    const { fetch } = await openPage(
      path,
      start(),
      { ...answers, "GET /api/lists": lists },
      ["plan:view", "plan:edit", "people:view"],
    );
    expect(conversionsRead(fetch)).toBe(false);
  });

  it("says the proposals couldn't load when the conversions fail to be read", async () => {
    serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: ["plan:view", "plan:edit", "people:view"],
        }),
      "GET /api/projects": () => Response.json(withRework()),
      "GET /api/projects/choices": choices,
      "GET /api/lists": lists,
      "GET /api/effort-conversions": () =>
        Response.json({ worded: true, error: "Down" }, { status: 500 }),
    });
    renderApp("/projects?tab=proposals");
    expect(
      await screen.findByText(/could not load the proposals/u),
    ).toBeDefined();
  });
});
