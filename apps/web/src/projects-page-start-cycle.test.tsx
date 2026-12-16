// SPDX-License-Identifier: Apache-2.0

// Tests for a feature's empty Start cycle on Features: its target cycle in grey, saying where it
// comes from in the table, in its details and on a draft's Live line.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { featureDraft, recordCell } from "./test-support.tsx";
import {
  answers,
  cycleOne,
  featurePlan,
  openPage,
  projectStreamId,
  second,
  sidePanel,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const words = "Fictional Stream: 27.2";
const source = `Target cycle: ${words}`;
const open = `/features?open=${second.id}`;

const startCell = () => recordCell(second.id, "startCycle") as HTMLElement;

const startRow = async () => {
  const term = await within(sidePanel()).findByText("Start cycle", {
    selector: "dt",
  });
  return term.nextElementSibling as HTMLElement;
};

const starting = { startStreamId: projectStreamId, startCycle: cycleOne };

// Fictional Second, its empty start drafted to the cycle before its target.
const drafted = () =>
  featurePlan({
    features: [
      {
        ...second,
        ...starting,
        draft: featureDraft({
          action: "changed",
          changed: ["startCycle"],
          live: { startStreamId: null, startCycle: null },
        }),
      },
    ],
  });

// Its start drafted, and its target moved from 27.1 to 27.2, by one draft, or by a private change over
// a submitted one, whose values are given.
const retargeted = (over: Partial<ReturnType<typeof featureDraft>> = {}) =>
  featurePlan({
    features: [
      {
        ...second,
        ...starting,
        draft: {
          ...featureDraft({
            action: "changed",
            changed: ["startCycle", "targetCycle"],
            live: {
              startStreamId: null,
              startCycle: null,
              targetStreamId: projectStreamId,
              targetCycle: cycleOne,
            },
          }),
          ...over,
        },
      },
    ],
  });

describe("a feature's empty Start cycle", () => {
  it("says in its cell's tip, and read aloud, that it comes from the Target cycle", async () => {
    await openPage("/features", featurePlan(), answers);
    const shown = await within(startCell()).findByText(words);
    expect(shown.closest("[style*='italic']")).not.toBeNull();
    expect(within(startCell()).getByText(source)).not.toBeNull();

    await userEvent.hover(shown);
    expect((await screen.findByRole("tooltip")).textContent).toBe(source);
  });

  it("says where it comes from in the details", async () => {
    await openPage(open, featurePlan(), answers);
    const shown = within(await startRow()).getByText(source);
    expect(shown.closest("[style*='italic']")).not.toBeNull();
  });

  it("says where it comes from on a drafted start's Live line", async () => {
    await openPage(open, drafted(), answers);
    const row = await startRow();
    expect(row.textContent).toContain("Fictional Stream: 27.1");
    const live = within(row).getByText(source);
    expect(live.closest("[style*='italic']")).not.toBeNull();
  });

  it("is read aloud after a drafted start as what is live", async () => {
    await openPage("/features", drafted(), answers);
    await within(startCell()).findByText("Fictional Stream: 27.1");
    expect(startCell().textContent).toContain(`, draft, live ${source}`);
  });

  it("names the live target, not the drafted one, where a draft changes both", async () => {
    await openPage(open, retargeted(), answers);
    const row = await startRow();
    expect(
      within(row).getByText("Target cycle: Fictional Stream: 27.1"),
    ).not.toBeNull();
    expect(row.textContent).not.toContain("27.2");
  });

  it("names each version's own target under a private change over a submitted one", async () => {
    // Given a submitted move of the target from 27.1 to 27.2, and a private start over it
    await openPage(
      "/features",
      retargeted({
        unpublished: true,
        shared: {
          action: "changed",
          state: "waiting",
          fields: featureDraft({
            live: { startStreamId: null, startCycle: null },
          }).live,
          changed: ["startStreamId", "startCycle"],
        },
      }),
      answers,
    );
    await within(startCell()).findByText("Fictional Stream: 27.1");

    // Then the submitted row's start comes from the moved target, and the live one's from the first
    expect(startCell().textContent).toContain(
      ", live Target cycle: Fictional Stream: 27.1",
    );
    const sources = screen
      .getAllByText(/^Target cycle: /)
      .map(({ textContent }) => textContent);
    expect(sources).toEqual([
      "Target cycle: Fictional Stream: 27.2",
      "Target cycle: Fictional Stream: 27.1",
    ]);
  });

  it("isn't named under a start that is set", async () => {
    await openPage(
      open,
      featurePlan({ features: [{ ...second, ...starting }] }),
      answers,
    );
    const row = await startRow();
    expect(row.textContent).toContain("Fictional Stream: 27.1");
    expect(row.textContent).not.toContain("Target cycle");
  });
});
