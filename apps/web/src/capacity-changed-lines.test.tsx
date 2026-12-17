// SPDX-License-Identifier: Apache-2.0

// Tests for the lines of a month's cell on Capacity beside live: only the line a draft changes is
// semibold, on People and Features, in the record's own row, the published draft's and Live's.

import type { Allocations } from "@fathom/shared";
import { screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { allocations, openAllocations } from "./test-capacity.tsx";
import { gridNow, recordCell } from "./test-support.tsx";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(`${gridNow}T12:00:00Z`));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

type One = Allocations["allocations"][number];
const [given] = allocations.allocations as [One];
const month = "2027-03";

const waiting = {
  action: "changed" as const,
  state: "waiting" as const,
  months: { [month]: 70 },
  madeBy: "Engineering Manager",
  madeAt: null,
};

// Casey on Checkout, which the draft given changes, and on Ledger, and Blair on Checkout, which no
// draft changes.
const withDraft = (draft: One["draft"]): Allocations => ({
  ...allocations,
  features: allocations.features.flatMap((feature) => [
    feature,
    ...(feature.id === "f-checkout"
      ? [{ ...feature, id: "f-ledger", name: "Ledger" }]
      : []),
  ]),
  allocations: [
    { ...given, months: { [month]: 50 }, ...(draft && { draft }) },
    {
      ...given,
      id: "a-ledger",
      featureId: "f-ledger",
      months: { [month]: 25 },
    },
    { ...given, id: "a-blair", personId: "p-blair", months: { [month]: 25 } },
  ],
});

const tabs = [
  { tab: "people", record: "p-casey", changed: "Checkout", kept: "Ledger" },
  {
    tab: "features",
    record: "f-checkout",
    changed: "Casey Fictional",
    kept: "Blair Fictional",
  },
] as const;

const semibold = '[class*="changedValue"]';

// Each line of a cell, as its name and share, with whether it's all semibold.
const linesOf = (cell: Element | undefined) =>
  [...(cell?.querySelectorAll("[data-tip]") ?? [])].flatMap((line) => {
    const [, name, share] =
      /(Checkout|Ledger|\w+ Fictional).*?(\d+%)$/u.exec(line.textContent) ?? [];
    return name === undefined
      ? []
      : [[name, share, line.matches(semibold)] as const];
  });

async function rowsOf(
  { tab, record }: (typeof tabs)[number],
  draft: One["draft"],
  show = "both",
) {
  openAllocations(`?mode=${tab}&show=${show}`, {
    allocationsAnswer: () => Response.json(withDraft(draft)),
  });
  await screen.findByRole("grid");
  const own = recordCell(record, month) as HTMLTableCellElement;
  const row = own.closest("tr") as HTMLTableRowElement;
  const below = (from: Element | null | undefined) =>
    from?.nextElementSibling as HTMLTableRowElement | null | undefined;
  const cells = [row, below(row), below(below(row))].map(
    (one) => one?.cells[own.cellIndex],
  );
  return { own, cells };
}

describe.each(tabs)("a month's lines beside live on $tab", (tab) => {
  const { changed, kept } = tab;

  it.each([
    ["waiting", waiting, "draftCell"],
    ["rejected", { ...waiting, state: "rejected" as const }, "rejectedCell"],
    ["private", { ...waiting, unpublished: true }, undefined],
  ])("sets only the line a %s draft changes in semibold", async (...one) => {
    const [, draft, tint] = one;
    const { own, cells } = await rowsOf(tab, draft);

    // Then the changed line is semibold with its share, the other isn't, and the cell isn't as a
    // whole, though it keeps its tint
    expect(
      Object.fromEntries(linesOf(own).map(([name, , bold]) => [name, bold])),
    ).toEqual({
      [changed]: true,
      [kept]: false,
    });
    expect(own.className).toContain("semiboldParts");
    expect(
      ["draftCell", "rejectedCell"].find((name) =>
        own.className.includes(name),
      ),
    ).toBe(tint);

    // And the Live row sets neither
    expect(linesOf(cells[1]).map(([, , bold]) => bold)).toEqual([false, false]);
  });

  it("sets only the changed line in semibold on a published draft's row under a private change", async () => {
    const { cells } = await rowsOf(tab, {
      ...waiting,
      months: { [month]: 60 },
      unpublished: true,
      shared: {
        action: "changed",
        state: "waiting",
        fields: { months: { [month]: 70 } },
        changed: ["months"],
        changedBy: { months: "Engineering Manager" },
      },
    });

    expect(
      cells.map((cell) =>
        Object.fromEntries(
          linesOf(cell).map(([name, ...rest]) => [name, rest]),
        ),
      ),
    ).toEqual([
      { [changed]: ["60%", true], [kept]: ["25%", false] },
      { [changed]: ["70%", true], [kept]: ["25%", false] },
      { [changed]: ["50%", false], [kept]: ["25%", false] },
    ]);
    expect(cells[1]?.className).toContain("semiboldParts");
  });

  it("sets no line in semibold with drafts applied", async () => {
    const { own } = await rowsOf(tab, waiting, "drafts");

    expect(linesOf(own).map(([, , bold]) => bold)).toEqual([false, false]);
  });
});
