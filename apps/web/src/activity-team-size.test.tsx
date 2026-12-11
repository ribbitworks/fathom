// SPDX-License-Identifier: Apache-2.0

// Tests for Activities' Start, a month with no default, and Team size, worked out from the start to
// the activity's end, whichever that is.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import type { Activity } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { activityColumns } from "./activity-table.tsx";
import { teamSizeColumnKey } from "./planning-columns.tsx";
import { TableTips, tipAttribute } from "./table-tips.tsx";
import { activity, milestone, project } from "./test-projects-page.tsx";
import { fictionalRelease, fictionalStream } from "./test-releases.ts";
import { choices, teamSizeSettings, testTheme } from "./test-support.tsx";

const releaseId = "30000000-0000-4000-8000-000000000001";

// A project whose last milestone is on Wed Mar 31, 2027, and a release whose last cycle is 27.2.
const projects = [
  project({
    milestones: [
      milestone({ name: "Fictional Kickoff", date: "2027-01-04" }),
      milestone({ id: "m2", name: "Fictional Handover", date: "2027-03-31" }),
    ],
    dates: { first: "2027-01-04", last: "2027-03-31", nextDelivery: null },
  }),
];
const streams = [
  fictionalStream({
    releases: [fictionalRelease({ id: releaseId, lastCycle: "2027-04-01" })],
  }),
];

const seeing = activityColumns(
  choices({ projects, streams, teamSize: teamSizeSettings }),
);
const unseeing = activityColumns(choices({ projects, streams }));
const columnOf = (key: string) => {
  const found = seeing.find((column) => column.key === key);
  if (found === undefined) throw new Error(`No ${key} column`);
  return found;
};
const start = columnOf("startMonth");
const team = columnOf(teamSizeColumnKey);

// 1,280 h of effort, needed by Jun 2027, starting in Jan 2027.
const planned = (more: Partial<Activity> = {}) =>
  activity({
    estimateHours: 1280,
    startMonth: "2027-01",
    neededBy: "2027-06",
    ...more,
  });

const tipOf = (record: Activity) => {
  render(
    <MantineProvider theme={testTheme}>
      <TableTips>{team.content?.(record)}</TableTips>
    </MantineProvider>,
  );
  return document
    .querySelector(`[${tipAttribute}]`)
    ?.getAttribute(tipAttribute);
};

describe("an activity's Start", () => {
  it("comes just before Needed by", () => {
    const keys = seeing.map(({ key }) => key);
    expect(keys.indexOf("startMonth")).toBe(keys.indexOf("neededBy") - 1);
  });

  it("is a month, shown and saved as Needed by is, with no default", () => {
    expect(start.kind).toBe("month");
    expect(start.label).toBe("Start");
    expect(start.value(planned())).toBe("2027-01");
    expect(start.value(activity())).toBe("");
    expect(start.change("2027-04")).toEqual({ startMonth: "2027-04" });
  });
});

describe("an activity's Team size", () => {
  it("is offered only with what it is worked out from, before Staffed", () => {
    const keys = seeing.map(({ key }) => key);
    expect(keys.indexOf(teamSizeColumnKey)).toBe(keys.indexOf("staffed") - 1);
    expect(unseeing.map(({ key }) => key)).not.toContain(teamSizeColumnKey);
  });

  it("runs to the end of its Needed by, in whole months", () => {
    // 1,280 h and 10% over 6 months at 128 h each.
    expect(team.value(planned())).toBe("1.8");
    expect(tipOf(planned())).toBe(
      "Jan 1, 2027 to Jun 30, 2027 (Needed by): 6 months at 128 h a month each. Includes a 10% buffer",
    );
  });

  it("runs to its project's last milestone, in working days, without a Needed by", () => {
    // 1,280 h and 10% over the 64 working days from Jan 1 to Mar 31, 2027, at 6.4 h each.
    expect(team.value(planned({ neededBy: null }))).toBe("3.4");
    expect(tipOf(planned({ neededBy: null }))).toBe(
      "Jan 1, 2027 to Mar 31, 2027 (project's last milestone): 64 working days at 6.4 h a day each. Includes a 10% buffer",
    );
  });

  it("runs to its project's last milestone as the view shows the project's dates", () => {
    // Live, the project's dates are its live ones, whatever its milestones' drafts make them.
    const live = activityColumns(
      choices({
        projects: [
          project({
            milestones: [milestone({ date: "2027-02-26" })],
            dates: { first: null, last: "2027-03-31", nextDelivery: null },
          }),
        ],
        streams,
        teamSize: teamSizeSettings,
      }),
    ).find(({ key }) => key === teamSizeColumnKey);
    expect(live?.value(planned({ neededBy: null }))).toBe("3.4");
  });

  it("runs to the end of its release's last cycle, for a release's activity", () => {
    const ofRelease = planned({ neededBy: null, projectId: null, releaseId });
    // 1,280 h and 10% over Jan to Jun 2027 at 128 h a month.
    expect(team.value(ofRelease)).toBe("1.8");
    expect(tipOf(ofRelease)).toBe(
      "Jan 1, 2027 to Jun 30, 2027 (release's last cycle, 27.2): 6 months at 128 h a month each. Includes a 10% buffer",
    );
  });

  it("is empty without effort, a start or an end", () => {
    expect(team.value(planned({ estimateHours: null }))).toBe("");
    expect(team.value(planned({ startMonth: null }))).toBe("");
    expect(
      team.value(planned({ neededBy: null, projectId: null, releaseId: null })),
    ).toBe("");
  });

  it("is empty where its end can't be found", () => {
    expect(
      team.value(planned({ neededBy: null, projectId: "p-unknown" })),
    ).toBe("");
    expect(
      team.value(
        planned({ neededBy: null, projectId: null, releaseId: "r-unknown" }),
      ),
    ).toBe("");
    const noMilestones = activityColumns(
      choices({ projects: [project()], streams, teamSize: teamSizeSettings }),
    ).find(({ key }) => key === teamSizeColumnKey);
    expect(noMilestones?.value(planned({ neededBy: null }))).toBe("");
  });

  it("is empty over a release cycle no schedule lays out", () => {
    const laidOut = activityColumns(
      choices({
        projects,
        streams: [
          fictionalStream({
            releases: [
              fictionalRelease({ id: releaseId, lastCycle: "2031-01-01" }),
            ],
          }),
        ],
        teamSize: teamSizeSettings,
      }),
    ).find(({ key }) => key === teamSizeColumnKey);
    expect(
      laidOut?.value(planned({ neededBy: null, projectId: null, releaseId })),
    ).toBe("");
  });

  it("is never changed, and changes with the effort, the start and each end", () => {
    expect(team.readOnly).toBe(true);
    expect(team.changesWith).toEqual([
      "estimateHours",
      "startMonth",
      "neededBy",
      "projectId",
      "releaseId",
    ]);
  });

  it("is live as the record was before its draft changed the effort", () => {
    const draft = { changed: ["estimateHours"], live: { estimateHours: 640 } };
    // 640 h and 10% over 6 months at 128 h each.
    expect(team.live(draft as never, planned())).toBe("0.9");
  });

  it("is empty from a draft alone, which holds only what it changed", () => {
    const draft = { changed: ["estimateHours"], live: { estimateHours: 640 } };
    expect(team.live(draft as never)).toBe("");
  });

  it("shows nothing where it is empty", () => {
    render(
      <MantineProvider theme={testTheme}>
        <TableTips>
          {team.content?.(planned())}
          {team.content?.(planned({ startMonth: null }))}
        </TableTips>
      </MantineProvider>,
    );
    expect(screen.getAllByText(/\d\.\d/)).toHaveLength(1);
  });
});
