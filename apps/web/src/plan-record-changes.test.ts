// SPDX-License-Identifier: Apache-2.0

// Tests for the plan as it is shown with a change to an activity applied, or its draft discarded,
// before it is saved.

import { expect, it } from "vitest";
import { noValues } from "./added-columns.ts";
import { discarded, withRecordChange } from "./plan-record-changes.ts";
import { activity, plan } from "./test-projects-page.tsx";

it("moves an activity to a project, clearing its release, with both drafted", () => {
  const next = withRecordChange(
    plan({
      activities: [activity({ id: "a1", releaseId: "r1", projectId: null })],
    }),
    "activity",
    "a1",
    { projectId: "p1" },
  ).activities[0];

  expect(next).toMatchObject({ projectId: "p1", releaseId: null });
  expect(next?.draft).toMatchObject({
    changed: ["projectId", "releaseId"],
    live: { projectId: null, releaseId: "r1" },
  });
});

it("drafts only the name of an activity renamed", () => {
  const start = plan({ activities: [activity({ id: "a1" })] });
  expect(
    withRecordChange(start, "activity", "a1", { name: "Renamed" }).activities[0]
      ?.draft?.changed,
  ).toEqual(["name"]);
});

const published = {
  action: "changed" as const,
  changed: ["name", "c1"],
  live: { ...noValues(), name: "Fictional Migration", values: { c1: [] } },
  state: "rejected" as const,
  reason: "Fictional reason",
  madeBy: "Fictional Maker",
  madeAt: null,
  changedBy: { name: "Fictional Maker", c1: "Fictional Maker" },
  needsOtherApprover: true,
  discardable: true,
  uses: [],
};

const rejected = activity({
  name: "Fictional Rename",
  values: { c1: ["o1"], c2: ["o2"] },
  draft: published,
});

it("shows a rejected draft discarded as its record is live, as the server answers", () => {
  const live = discarded(rejected);
  expect(live).toMatchObject({ name: "Fictional Migration" });
  expect(live?.values).toEqual({ c2: ["o2"] });
  expect(live?.draft).toBeUndefined();
});
