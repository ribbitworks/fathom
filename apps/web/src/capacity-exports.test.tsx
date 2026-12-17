// SPDX-License-Identifier: Apache-2.0

// Tests for the export of Capacity's People and Features grids: the question naming the
// details their months hold, the file's column per month, and what the server records.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  allocations,
  grid,
  openAllocations,
  seesAllocations,
} from "./test-capacity.tsx";
import { bodyOf, gridNow, savedFiles } from "./test-support.tsx";

const recorded = () => Response.json({ recorded: true });

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Exports the grid shown as a CSV file, answering its question, and gives the question's words and
// the file's lines.
async function exported(files: ReturnType<typeof savedFiles>) {
  await userEvent.click(screen.getByRole("button", { name: "Export" }));
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "CSV file" }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: /^Export .* data\?$/u,
  });
  const question = dialog.textContent;
  await userEvent.click(within(dialog).getByRole("button", { name: "Export" }));
  await waitFor(() => {
    expect(files).toHaveLength(1);
  });
  return {
    question,
    lines: ((await files[0]?.text()) ?? "").split("\r\n"),
  };
}

const sentExport = () => bodyOf(vi.mocked(fetch), "POST", "/api/exports")[0];

describe("Exporting Capacity's People", () => {
  it("asks about the dates the months hold, then writes a column per month with each line's share, recorded as Allocations", async () => {
    // Given Casey on Checkout at 50% in March and April 2027
    const files = savedFiles();
    openAllocations("", { more: { "POST /api/exports": recorded } });
    await grid();

    // When the grid is exported
    const { question, lines } = await exported(files);

    // Then the question names the dates, and the file has a column per month, Casey's months
    // naming the work and its share
    expect(question).toContain("Start date, End date");
    expect(question).not.toContain("Hiring plan");
    expect(lines[0]).toMatch(/^Draft,Change,Person,.*Mar 2027,Apr 2027,/u);
    const casey = lines.find((line) => line.includes(",Casey Fictional,"));
    expect(casey).toContain("Checkout 50%,Checkout 50%");

    // And the server records Allocations with those details
    expect(sentExport()).toMatchObject({
      table: "allocations",
      details: ["startDate", "endDate"],
    });
  });
  it("names the hiring plan too, where a reader sent the plan exports a planned hire's row", async () => {
    // Given a reader sent the hiring plan, with Payments tester, a planned hire, among the rows
    const files = savedFiles();
    openAllocations("", {
      permissions: [
        ...seesAllocations,
        "confidential:view",
        "configuration:view",
        "hiring-plan:view",
      ],
      more: { "POST /api/exports": recorded },
    });
    await grid();

    // When the grid is exported
    const { question } = await exported(files);

    // Then the question and the server are told of the hiring plan
    expect(question).toContain("Hiring plan");
    expect(sentExport()).toMatchObject({
      details: ["startDate", "endDate", "hiringPlan"],
    });
  });
});

describe("Exporting Capacity's Allocations under a feature's rename", () => {
  it("names the work as the Draft view does", async () => {
    // Given Checkout's waiting rename to Checkout Phase 2
    const files = savedFiles();
    openAllocations("", {
      allocationsAnswer: () =>
        Response.json({
          ...allocations,
          features: allocations.features.map((feature) =>
            feature.id === "f-checkout"
              ? {
                  ...feature,
                  name: "Checkout Phase 2",
                  rename: {
                    action: "changed",
                    changed: ["name"],
                    live: { name: "Checkout" },
                    state: "waiting",
                  },
                }
              : feature,
          ),
        }),
      more: { "POST /api/exports": recorded },
    });
    await grid();

    // When the grid is exported
    const { lines } = await exported(files);

    // Then Casey's months name it as drafted, as the grid shows it beside live
    const casey = lines.filter((line) => line.includes(",Casey Fictional,"));
    expect(casey).toHaveLength(1);
    expect(casey[0]).toContain("Checkout Phase 2 50%,Checkout Phase 2 50%");
  });
});

describe("Exporting Capacity's Features", () => {
  it("asks about the dates, then writes a column per month, recorded as Features", async () => {
    // Given the fictional allocations, a row for each work
    const files = savedFiles();
    openAllocations("", {
      tab: "features",
      more: { "POST /api/exports": recorded },
    });
    await screen.findByRole("grid", { name: "Features by month" });

    // When the grid is exported
    const { question, lines } = await exported(files);

    // Then the question names the dates, and the file a column per month with each share
    expect(question).toContain("(Start date, End date)");
    expect(lines[0]).toMatch(/^Draft,Change,Work,.*Mar 2027,/u);
    expect(lines.find((line) => line.includes(",Checkout,"))).toContain(
      "Casey Fictional 50%",
    );
    expect(sentExport()).toMatchObject({
      table: "capacity-features",
      details: ["startDate", "endDate"],
    });
  });

  it("starts a month outside the work's own months with Not started or Ended", async () => {
    // Given Checkout, over March 2027 alone, with Casey on it in April too
    const files = savedFiles();
    openAllocations("", {
      tab: "features",
      allocationsAnswer: () =>
        Response.json({
          ...allocations,
          allocations: allocations.allocations
            .filter(({ id }) => id === "a-1")
            .map((one) => ({ ...one, months: { "2027-03": 50 } })),
          features: allocations.features.map((feature) => ({
            ...feature,
            effort: {
              live: {
                estimate: 100,
                needed: 120,
                firstMonth: "2027-03",
                lastMonth: "2027-03",
                ends: null,
                team: null,
              },
            },
          })),
        }),
      more: { "POST /api/exports": recorded },
    });
    await screen.findByRole("grid", { name: "Features by month" });

    // When the grid is exported
    const { lines } = await exported(files);

    // Then its months say so before and after March
    expect(lines.find((line) => line.includes(",Checkout,"))).toMatch(
      /Not started,Casey Fictional 50%,Ended; Casey Fictional 50%/u,
    );
  });

  it("names the hiring plan too, where a reader sent the plan exports a planned hire's allocation", async () => {
    // Given a reader sent the hiring plan, with Payments tester, a planned hire, on Checkout
    const files = savedFiles();
    openAllocations("", {
      tab: "features",
      permissions: [
        ...seesAllocations,
        "confidential:view",
        "configuration:view",
        "hiring-plan:view",
      ],
      more: { "POST /api/exports": recorded },
    });
    await screen.findByRole("grid", { name: "Features by month" });

    // When the grid is exported
    const { question } = await exported(files);

    // Then the question and the server are told of the hiring plan
    expect(question).toContain("Hiring plan");
    expect(sentExport()).toMatchObject({
      table: "capacity-features",
      details: ["startDate", "endDate", "hiringPlan"],
    });
  });
});
