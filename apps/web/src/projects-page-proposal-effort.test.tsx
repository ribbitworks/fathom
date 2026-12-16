// SPDX-License-Identifier: Apache-2.0

// Tests for a proposal's Effort: its features' total in grey unless one is typed, in the table and
// in its details, and a typed one cleared back to the total.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { featureDraft, recordCell } from "./test-support.tsx";
import {
  feature,
  openPage,
  plan,
  proposal,
  proposalId,
  saved,
  sent,
  sidePanel,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const approvals = {
  ...feature("Fictional Approvals", null),
  estimateHours: 560,
};
const notes = { ...feature("Fictional Notes", null), estimateHours: 1220 };
const unsized = { ...feature("Fictional Unsized", null), estimateHours: null };
const typedId = "10000000-0000-4000-8000-0000000000e1";
const noneId = "10000000-0000-4000-8000-0000000000e2";

// One proposal of each: its features' total, a typed Effort, and features without any.
const efforts = (typedHours: number | null = 2400) =>
  plan({
    features: [approvals, notes, unsized],
    proposals: [
      proposal({ featureIds: [approvals.id, notes.id] }),
      proposal({
        id: typedId,
        name: "Fictional Typed",
        featureIds: [approvals.id, notes.id],
        estimateHours: typedHours,
      }),
      proposal({
        id: noneId,
        name: "Fictional None",
        featureIds: [unsized.id],
      }),
    ],
  });

const inDays = (more = "") =>
  `/projects?tab=proposals&units=${encodeURIComponent(
    JSON.stringify({ estimateHours: "person-days" }),
  )}${more}`;

const effortCell = (id: string) =>
  recordCell(id, "estimateHours") as HTMLElement;

// What a cell or a row shows in grey italics, as a value filled in for an empty one.
const filledIn = (shown: HTMLElement) =>
  shown.querySelector<HTMLElement>("[style*='italic']")?.textContent;

const effortRow = async () => {
  const term = await within(sidePanel()).findByText("Effort", {
    selector: "dt",
  });
  return term.nextElementSibling as HTMLElement;
};

describe("a proposal's Effort", () => {
  it("shows its features' total in grey, a typed one plain, and none empty", async () => {
    await openPage(inDays(), efforts());
    await screen.findByText("Fictional Typed");

    expect(filledIn(effortCell(proposalId))).toContain("222.5 PD");
    expect(effortCell(typedId).textContent).toContain("300 PD");
    expect(filledIn(effortCell(typedId))).toBeUndefined();
    expect(effortCell(noneId).textContent).toBe("");
  });

  it("sorts by the total where none is typed", async () => {
    await openPage(
      inDays(`&sort=${encodeURIComponent(JSON.stringify(["estimateHours"]))}`),
      efforts(800),
    );
    await screen.findByText("Fictional Typed");
    const names = screen
      .getAllByRole("row")
      .map(({ textContent }) => textContent)
      .filter((text) => text.includes("Fictional"));
    expect(
      names.map((text) => /Fictional (Typed|Proposal|None)/.exec(text)?.[0]),
    ).toEqual(["Fictional Typed", "Fictional Proposal", "Fictional None"]);
  });

  it("shows a typed one in the details with its features' total under it", async () => {
    await openPage(inDays(`&open=${typedId}`), efforts());
    const effort = await effortRow();
    expect(effort.textContent).toContain("300 person-days (2,400 hours)");
    expect(effort.textContent).toContain("Features: 222.5 person-days");
  });

  it("names each feature's effort in the tip on the total", async () => {
    await openPage(inDays(`&open=${typedId}`), efforts());
    const effort = await effortRow();
    await userEvent.hover(
      within(effort).getByText("Features: 222.5 person-days"),
    );
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "Fictional Approvals 70, Fictional Notes 152.5",
    );
  });

  it("says in a filled-in total's tip where it comes from, naming each feature's effort", async () => {
    await openPage(inDays(), efforts());
    await userEvent.hover(within(effortCell(proposalId)).getByText("222.5 PD"));
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "Features: 222.5 person-days\nFictional Approvals 70, Fictional Notes 152.5",
    );
  });

  it("rounds a filled-in total in its tip as its cell does", async () => {
    // Given a proposal whose one feature is an hour, an eighth of a person-day, shown to no places
    const hour = { ...feature("Fictional Hour", null), estimateHours: 1 };
    await openPage(
      inDays(
        `&places=${encodeURIComponent(JSON.stringify({ estimateHours: 0 }))}`,
      ),
      plan({
        features: [hour],
        proposals: [proposal({ featureIds: [hour.id] })],
      }),
    );
    // When its total, rounded up to 1 PD, is pointed at
    await userEvent.hover(
      await waitFor(() => within(effortCell(proposalId)).getByText("1 PD")),
    );

    // Then its tip names the same amount, its parts rounded as it is
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "Features: 1 person-day\nFictional Hour 1",
    );
  });

  it("shows the total in grey in the details where none is typed, saying where it comes from", async () => {
    await openPage(inDays(`&open=${proposalId}`), efforts());
    const effort = await effortRow();
    expect(filledIn(effort)).toBe("Features: 222.5 person-days");
    await userEvent.hover(
      within(effort).getByText("Features: 222.5 person-days"),
    );
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "Fictional Approvals 70, Fictional Notes 152.5",
    );
  });

  it("shows none in the details where no feature has an effort", async () => {
    await openPage(inDays(`&open=${noneId}`), efforts());
    expect((await effortRow()).textContent).toContain("None");
  });

  it("clears a typed one with the field's ×, saving none, the total showing under it", async () => {
    const path = `PUT /api/proposals/${typedId}`;
    const { fetch } = await openPage(inDays(`&open=${typedId}`), efforts(), {
      [path]: saved(() => efforts(null)),
    });
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: "Change Effort" }),
    );
    expect((await effortRow()).textContent).toContain(
      "Features: 222.5 person-days",
    );
    await userEvent.click(
      within(await effortRow()).getByRole("button", { name: /^Clear/ }),
    );
    await userEvent.click(screen.getByRole("heading", { name: "Projects" }));
    await waitFor(() => {
      expect(sent(fetch, path)).toMatchObject([{ estimateHours: null }]);
    });
  });

  it("shows to a role that only reads the plan", async () => {
    await openPage(inDays(), plan({ ...efforts(), canEdit: false }), {}, [
      "plan:view",
      "people:view",
    ]);
    await screen.findByText("Fictional Typed");
    expect(effortCell(typedId).textContent).toContain("300 PD");
    expect(effortCell(proposalId).textContent).toContain("222.5 PD");
  });

  // Fictional Approvals drafted from 160 hours, live, to 560.
  const drafted = (more: Partial<ReturnType<typeof proposal>> = {}) => {
    const shown = efforts();
    return {
      ...shown,
      features: [
        {
          ...approvals,
          draft: featureDraft({
            action: "changed",
            changed: ["estimateHours"],
            live: { estimateHours: 160 },
          }),
        },
        notes,
        unsized,
      ],
      proposals: [proposal({ featureIds: [approvals.id, notes.id], ...more })],
    };
  };

  it("adds up the features' live efforts in the Live view", async () => {
    await openPage(inDays("&show=live"), drafted());
    expect(await screen.findByText("172.5 PD")).not.toBeNull();
    expect(screen.queryByText("222.5 PD")).toBeNull();
  });

  const typedOver = (live: number | null) =>
    drafted({
      estimateHours: 2400,
      draft: featureDraft({
        action: "changed",
        changed: ["estimateHours"],
        live: { estimateHours: live },
      }),
    });

  it("shows the features' live total on a drafted typed one's Live line, saying where it comes from", async () => {
    await openPage(inDays(`&open=${proposalId}`), typedOver(null));
    const effort = await effortRow();
    const live = within(effort).getByText("Features: 172.5 person-days");
    expect(live.closest("[style*='italic']")).not.toBeNull();
    await userEvent.hover(live);
    expect((await screen.findByRole("tooltip")).textContent).toBe(
      "Fictional Approvals 20, Fictional Notes 152.5",
    );
    expect(effort.textContent.match(/Features:/g)).toHaveLength(1);
  });

  it("reads the features' live total aloud after a drafted typed one as what is live", async () => {
    await openPage(inDays(), typedOver(null));
    await screen.findByText("300 PD");
    expect(effortCell(proposalId).textContent).toContain(
      ", draft, live Features: 172.5 person-days",
    );
  });

  it("shows no features' total under a drafted typed one whose live one is typed too", async () => {
    await openPage(inDays(`&open=${proposalId}`), typedOver(1600));
    const effort = await effortRow();
    expect(effort.textContent).toContain("200 person-days (1,600 hours), live");
    expect(effort.textContent).not.toContain("Features:");
  });

  it("adds up the features' live efforts in a drafted proposal's Live row", async () => {
    await openPage(
      inDays(),
      drafted({
        name: "Fictional Renamed",
        draft: featureDraft({
          action: "changed",
          changed: ["name"],
          live: { name: "Fictional Proposal" },
        }),
      }),
    );
    expect(await screen.findByText("222.5 PD")).not.toBeNull();
    expect(screen.getByText("172.5 PD")).not.toBeNull();
  });
});
