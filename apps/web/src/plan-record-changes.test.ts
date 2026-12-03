// SPDX-License-Identifier: Apache-2.0

// Tests for the plan as it is shown with a change to an activity applied, before it is saved.

import { expect, it } from "vitest";
import { withRecordChange } from "./plan-record-changes.ts";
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
