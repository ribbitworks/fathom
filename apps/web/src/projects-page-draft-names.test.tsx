// SPDX-License-Identifier: Apache-2.0

// Tests for the names of projects and releases on the plan pages, where drafts change them.

import { afterEach, describe, expect, it, vi } from "vitest";
import { fictionalRelease } from "./test-releases.ts";
import { featureDraft, recordCell, recordDraft } from "./test-support.tsx";
import {
  activity,
  answers,
  cycleOne,
  featurePlan,
  first,
  openPage,
  planEditor,
  project,
  streamsWith,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const tipsIn = (cell: HTMLElement | null | undefined) =>
  [...(cell?.querySelectorAll("[data-tip]") ?? [])].map((marked) =>
    marked.getAttribute("data-tip"),
  );

describe("a project a draft renames, on Features", () => {
  const openIn = async (show: string, state: "waiting" | "rejected") => {
    await openPage(
      `/features?show=${show}`,
      featurePlan({
        canEdit: true,
        projects: [
          project({
            name: "Fictional Renamed",
            featureIds: [first.id],
            draft: recordDraft({
              state,
              changed: ["name"],
              live: { name: "Fictional Live" },
            }),
          }),
        ],
      }),
      answers,
      planEditor,
    );
    return recordCell(first.id, "projectIds");
  };

  it.each([
    ["live", "waiting", "FP-1 Fictional Live"],
    ["live", "rejected", "FP-1 Fictional Live"],
    ["drafts", "waiting", "FP-1 Fictional Renamed"],
    ["drafts", "rejected", "FP-1 Fictional Live"],
    ["both", "rejected", "FP-1 Fictional Renamed"],
  ] as const)("shows in %s, %s, as %s", async (show, state, name) => {
    expect((await openIn(show, state))?.textContent).toContain(name);
  });

  it("is marked rejected beside live", async () => {
    expect(
      tipsIn(await openIn("both", "rejected")).some((tip) =>
        tip?.startsWith("Rejected"),
      ),
    ).toBe(true);
  });
});

describe("a release only a rejected draft adds, on Features", () => {
  const rejectedRelease = () => ({
    ...answers,
    "GET /api/release-streams": streamsWith([
      fictionalRelease({
        name: "Fictional Rejected",
        firstCycle: cycleOne,
        lastCycle: cycleOne,
        draft: recordDraft({ action: "created", state: "rejected" }),
      }),
    ]),
  });
  const openIn = async (show: string) => {
    await openPage(
      `/features?show=${show}`,
      featurePlan(),
      rejectedRelease(),
      planEditor,
    );
    return recordCell(first.id, "release");
  };

  it.each(["live", "drafts"])("isn't named in %s", async (show) => {
    expect((await openIn(show))?.textContent).toContain("Not released yet");
  });

  it("isn't named in the Live row of a feature its cycle holds", async () => {
    await openPage(
      "/features?show=both",
      featurePlan({
        features: [
          {
            ...first,
            name: "Fictional Drafted",
            draft: featureDraft({
              changed: ["name"],
              live: { name: first.name },
            }),
          },
        ],
      }),
      rejectedRelease(),
      planEditor,
    );

    const rows = [...document.querySelectorAll('[role="grid"] tr')].map(
      (row) => row.textContent,
    );
    const liveRow = rows.find((row) => row.includes(first.name));
    expect(liveRow).toContain("Not released yet");
  });

  it("is named and marked rejected beside live", async () => {
    const cell = await openIn("both");
    expect(cell?.textContent).toContain("Fictional Rejected");
    expect(tipsIn(cell).some((tip) => tip?.startsWith("Rejected"))).toBe(true);
  });
});

describe("an activity moved off a project a draft renames, on Activities", () => {
  it("names the project as it is live in its Live row", async () => {
    const other = project({ id: crypto.randomUUID(), name: "Fictional Other" });
    const renamed = project({
      name: "Fictional Renamed",
      draft: recordDraft({
        changed: ["name"],
        live: { name: "Fictional Live" },
      }),
    });
    await openPage(
      "/activities?show=both",
      featurePlan({
        canEdit: true,
        projects: [renamed, other],
        activities: [
          activity({
            projectId: other.id,
            draft: recordDraft({
              changed: ["projectId"],
              live: { projectId: renamed.id },
            }),
          }),
        ],
      }),
      answers,
      planEditor,
    );

    const cells = [...document.querySelectorAll('[role="grid"] tr')].map(
      (row) => row.textContent,
    );
    expect(cells.some((text) => text.includes("Fictional Live"))).toBe(true);
    expect(cells.some((text) => text.includes("Fictional Renamed"))).toBe(
      false,
    );
  });
});
