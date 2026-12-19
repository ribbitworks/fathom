// SPDX-License-Identifier: Apache-2.0

// Tests for the marks of columns worked out from stored fields, each marked only where its value
// changes: Features' Team size and Release, and Target cycle, kept as its stream and cycle; and
// Projects' Last milestone, which its milestones' drafts move.

import type { Feature } from "@fathom/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { projectDateColumn } from "./project-grids.tsx";
import {
  detailRow,
  featureDraft,
  recordCell,
  recordDraft,
  teamSizeSettings,
} from "./test-support.tsx";
import { fictionalRelease } from "./test-releases.ts";
import {
  answers,
  choices,
  cycleOne,
  featurePlan,
  milestone,
  openPage,
  plan,
  project,
  projectStreamId,
  second,
  sidePanel,
  streamsWith,
  withRelease,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const dotted = (key: string) =>
  recordCell(second.id, key)?.querySelector("[class*='dotPlace']") !== null;

const dottedIn = (label: string) =>
  detailRow(label, sidePanel()).querySelector("[class*='dotPlace']") !== null;

const open = (drafted: Feature, more = {}, path = "/features") =>
  openPage(path, featurePlan({ features: [drafted] }), {
    ...answers,
    "GET /api/projects/choices": async () =>
      Response.json({
        ...(await choices().json()),
        teamSize: teamSizeSettings,
      }),
    ...more,
  });

describe("Features' worked-out columns under a draft", () => {
  it("leaves an empty Team size unmarked where a drafted Start cycle leaves it empty", async () => {
    await open({
      ...(second as Feature),
      estimateHours: null,
      startStreamId: projectStreamId,
      startCycle: cycleOne,
      draft: featureDraft({
        changed: ["startStreamId", "startCycle"],
        live: { startStreamId: null, startCycle: null },
      }),
    });
    expect([dotted("startCycle"), dotted("teamSize")]).toEqual([true, false]);
  });

  it("marks Release where a drafted Target cycle moves the feature out of its release", async () => {
    await open(
      {
        ...(second as Feature),
        draft: featureDraft({
          changed: ["targetCycle"],
          live: { targetStreamId: projectStreamId, targetCycle: cycleOne },
        }),
      },
      withRelease,
    );
    expect(dotted("release")).toBe(true);
  });

  it("marks a drafted Target cycle in its cell alone, with no dot in the row's slot", async () => {
    await open({
      ...(second as Feature),
      draft: featureDraft({
        changed: ["targetStreamId", "targetCycle"],
        live: { targetStreamId: null, targetCycle: null },
      }),
    });
    const slot = recordCell(second.id, "name")?.closest("tr");
    expect([
      dotted("targetCycle"),
      slot?.querySelector("[class*='_slot_'] [class*='dotPlace']") ?? null,
    ]).toEqual([true, null]);
  });
});

const movedProject = () =>
  project({
    milestones: [
      milestone({
        date: "2030-04-30",
        draft: recordDraft({
          changed: ["date"],
          live: { date: "2030-03-15" },
        }),
      }),
    ],
    dates: { first: "2030-04-30", last: "2030-04-30", nextDelivery: null },
    liveDates: { first: "2030-03-15", last: "2030-03-15", nextDelivery: null },
  });

describe("Projects' Last milestone in its details", () => {
  it("has its milestone's dot and its live date with the drafts applied", async () => {
    const moved = movedProject();
    await openPage(
      `/projects?show=drafts&open=${moved.id}`,
      plan({ projects: [moved] }),
    );
    expect([
      dottedIn("Last milestone"),
      detailRow("Last milestone", sidePanel()).textContent,
    ]).toEqual([true, expect.stringContaining("changed from “Mar 15, 2030”")]);
  });

  it("has its milestone's dot over its live date beside live", async () => {
    const moved = movedProject();
    await openPage(`/projects?open=${moved.id}`, plan({ projects: [moved] }));
    expect([
      dottedIn("Last milestone"),
      detailRow("Last milestone", sidePanel()).textContent,
    ]).toEqual([true, expect.stringContaining("Mar 15, 2030")]);
  });

  it("is the live date, unmarked, with Live only, as the project's live copy holds its live dates", async () => {
    const moved = movedProject();
    await openPage("/projects?show=live", plan({ projects: [moved] }));
    const cell = recordCell(moved.id, "last");
    expect([
      cell?.querySelector("[class*='dotPlace']") ?? null,
      cell?.textContent,
    ]).toEqual([null, "Mar 15, 2030"]);
  });
});

describe("Projects' Last milestone", () => {
  it("is marked by the draft of a milestone moving it, with its live date", async () => {
    const moved = movedProject();
    await openPage("/projects", plan({ projects: [moved] }));
    const cell = recordCell(moved.id, "last");
    expect([
      cell?.querySelector("[class*='dotPlace']") !== null,
      cell?.textContent,
    ]).toEqual([true, expect.stringContaining("Mar 15, 2030")]);
  });
});

describe("a project's date as it is live", () => {
  it("is the day its milestones give it as they are live, and empty without the project", () => {
    const last = projectDateColumn("last", "Last milestone");
    const moved = project({
      dates: { first: null, last: "2030-04-30", nextDelivery: null },
      liveDates: { first: null, last: "2030-03-15", nextDelivery: null },
    });
    expect([
      last.live(featureDraft(), moved),
      last.live(featureDraft(), project()),
      last.live(featureDraft()),
    ]).toEqual(["2030-03-15", "", ""]);
  });
});

describe("the same columns in a feature's details", () => {
  it("leave an empty Team size unmarked where a drafted Start cycle leaves it empty", async () => {
    await open(
      {
        ...(second as Feature),
        estimateHours: null,
        startStreamId: projectStreamId,
        startCycle: cycleOne,
        draft: featureDraft({
          changed: ["startStreamId", "startCycle"],
          live: { startStreamId: null, startCycle: null },
        }),
      },
      {},
      `/features?open=${second.id}`,
    );
    expect([dottedIn("Start cycle"), dottedIn("Team size")]).toEqual([
      true,
      false,
    ]);
  });

  it("keep the release draft's mark on Release where the feature's own draft moves it within that release", async () => {
    const renamed = fictionalRelease({
      name: "Fictional New",
      firstCycle: cycleOne,
      lastCycle: "2027-04-01",
      draft: recordDraft({
        changed: ["name"],
        live: { name: "Fictional Old" },
      }),
    });
    await open(
      {
        ...(second as Feature),
        draft: featureDraft({
          changed: ["targetCycle"],
          live: { targetStreamId: projectStreamId, targetCycle: cycleOne },
        }),
      },
      { "GET /api/release-streams": streamsWith([renamed]) },
      `/features?open=${second.id}`,
    );
    expect([dotted("release"), dottedIn("Release")]).toEqual([true, true]);
  });
});
