// SPDX-License-Identifier: Apache-2.0

// Unit tests for the span of a feature or activity, which its allocations' hours are counted over:
// approved, and as drafts make the records it is read from.

import { describe, expect, it } from "vitest";
import type { Draft, Recorded } from "./draft-records.ts";
import {
  type RecordKind,
  type RecordsState,
  stateOf,
  withVersion,
} from "./record-state.ts";
import {
  feature,
  kindState,
  recordsState,
  release,
  schedule,
  stream,
  twoStreams,
} from "./test-records-state.ts";
import { activitySpan, effortSides, featureSpan } from "./work-months.ts";

const today = "2027-03-10";
const reads = { readsProjects: true, today };

// The state with the record given drafted to be removed, and that removal rejected.
function removalRejected(
  state: RecordsState,
  type: RecordKind["type"],
  id: string,
): RecordsState {
  const removing = withVersion(state, type, id, undefined);
  const kind = stateOf(removing, type);
  const draft = kind.drafts.get(id) as Draft;
  return {
    ...removing,
    [type]: {
      ...kind,
      drafts: new Map([...kind.drafts, [id, { ...draft, state: "rejected" }]]),
    },
  };
}

// Streams with cycles in quarters from 2027, with the records given.
const plan = (parts: Partial<RecordsState> = {}): RecordsState =>
  recordsState({ ...twoStreams(), ...parts });

describe("a feature's span", () => {
  it("runs from its Start cycle's first month to its Target cycle's last, named by each", () => {
    const starting = {
      ...feature("2027-07-01"),
      startStreamId: stream,
      startCycle: "2027-01-01",
      neededBy: "2027-12",
    };

    expect(featureSpan(plan(), starting, "live")).toEqual({
      firstMonth: "2027-01",
      lastMonth: "2027-09",
      span: { start: { month: "2027-01" }, end: { month: "2027-09" } },
      ends: {
        start: { field: "startCycle", cycle: "27.1" },
        end: { field: "targetCycle", cycle: "27.3" },
      },
    });
  });

  it("starts with its Target cycle without a Start cycle, or one its schedule doesn't have", () => {
    const target = { field: "targetCycle", cycle: "27.2" };

    expect([
      featureSpan(plan(), feature("2027-04-01"), "live"),
      featureSpan(
        plan(),
        {
          ...feature("2027-04-01"),
          startStreamId: stream,
          startCycle: "2027-02-15",
        },
        "live",
      ),
    ]).toEqual([
      {
        firstMonth: "2027-04",
        lastMonth: "2027-06",
        span: { start: { month: "2027-04" }, end: { month: "2027-06" } },
        ends: { start: target, end: target },
      },
      {
        firstMonth: "2027-04",
        lastMonth: "2027-06",
        span: { start: { month: "2027-04" }, end: { month: "2027-06" } },
        ends: { start: target, end: target },
      },
    ]);
  });

  it("has none without a Target cycle, its Needed by being no end", () => {
    const none = { firstMonth: null, lastMonth: null };

    expect([
      featureSpan(
        plan(),
        {
          ...feature(null),
          startStreamId: stream,
          startCycle: "2027-01-01",
          neededBy: "2027-09",
        },
        "live",
      ),
      featureSpan(plan(), feature("2027-04-01", "stream-9"), "live"),
      featureSpan(plan(), undefined, "live"),
    ]).toEqual([none, none, none]);
  });

  it("ends with its schedule's last day, approved or as a draft makes it", () => {
    const ending = withVersion(plan(), "release-stream", stream, {
      ...schedule(),
      endsOn: "2027-05-15",
    });

    expect([
      featureSpan(ending, feature("2027-04-01"), "live").lastMonth,
      featureSpan(ending, feature("2027-04-01"), "drafted").lastMonth,
    ]).toEqual(["2027-06", "2027-05"]);
  });
});

describe("an activity's span", () => {
  const ofProject: Recorded = {
    name: "Fictional Work",
    projectId: "pr-1",
    startMonth: "2027-02",
  };
  const withMilestones = withVersion(
    plan({
      milestone: kindState([
        ["m-1", { projectId: "pr-1", date: "2027-08-20" }],
        ["m-2", { projectId: "pr-2", date: "2028-01-10" }],
      ]),
    }),
    "milestone",
    "m-3",
    { projectId: "pr-1", date: "2027-11-02" },
  );
  const lastMonth = (
    state: RecordsState,
    activity: Recorded | undefined,
    side: "live" | "drafted" = "live",
    read = reads,
  ) => activitySpan(state, activity, side, read).lastMonth;

  it("runs from its Start to the month it is needed by, before its project's", () => {
    expect(
      activitySpan(
        withMilestones,
        { ...ofProject, neededBy: "2027-07" },
        "live",
        reads,
      ),
    ).toEqual({
      firstMonth: "2027-02",
      lastMonth: "2027-07",
      span: { start: { month: "2027-02" }, end: { month: "2027-07" } },
      ends: { start: { field: "startMonth" }, end: { field: "neededBy" } },
    });
  });

  it("ends on its project's last milestone's day, approved or as drafts make them", () => {
    const spans = [
      activitySpan(withMilestones, ofProject, "live", reads),
      activitySpan(withMilestones, ofProject, "drafted", reads),
    ];

    expect(spans.map(({ lastMonth }) => lastMonth)).toEqual([
      "2027-08",
      "2027-11",
    ]);
    expect(spans[1]?.span?.end).toEqual({ day: "2027-11-02" });
    expect(spans[1]?.ends?.end).toEqual({ field: "project" });
  });

  it("counts from each allocation's first month without a Start, and has no span", () => {
    expect(
      activitySpan(
        withMilestones,
        { ...ofProject, startMonth: null },
        "live",
        reads,
      ),
    ).toEqual({ firstMonth: null, lastMonth: "2027-08" });
  });

  it("leaves out a Start after its end, as the forecast does", () => {
    expect(
      activitySpan(
        plan(),
        { neededBy: "2027-03", startMonth: "2027-05" },
        "live",
        reads,
      ),
    ).toEqual({ firstMonth: null, lastMonth: "2027-03" });
  });

  it("has a Start but no last month without an end", () => {
    expect(
      activitySpan(plan(), { startMonth: "2027-02" }, "live", reads),
    ).toEqual({ firstMonth: "2027-02", lastMonth: null });
  });

  it("leaves out a milestone drafted to be removed", () => {
    const removing = withVersion(
      plan({
        milestone: kindState([
          ["m-1", { projectId: "pr-1", date: "2027-08-20" }],
        ]),
      }),
      "milestone",
      "m-1",
      undefined,
    );

    expect([
      lastMonth(removing, ofProject),
      lastMonth(removing, ofProject, "drafted"),
    ]).toEqual(["2027-08", null]);
  });

  it("keeps a milestone or release whose removal was rejected, as it stays", () => {
    const milestones = removalRejected(
      plan({
        milestone: kindState([
          ["m-1", { projectId: "pr-1", date: "2027-08-20" }],
        ]),
      }),
      "milestone",
      "m-1",
    );
    const releases = removalRejected(
      plan({
        release: kindState([
          ["r-1", release("Fictional Alpha", "2027-01-01", "2027-04-01")],
        ]),
      }),
      "release",
      "r-1",
    );

    expect([
      lastMonth(milestones, ofProject, "drafted"),
      lastMonth(releases, { releaseId: "r-1" }, "drafted"),
    ]).toEqual(["2027-08", "2027-06"]);
  });

  it("is none for a project with no milestones, or a reader who can't read its project", () => {
    expect([
      lastMonth(plan(), ofProject),
      lastMonth(withMilestones, ofProject, "live", {
        readsProjects: false,
        today,
      }),
    ]).toEqual([null, null]);
  });

  it("ends with its release's last cycle, named, for a reader who can't read projects too", () => {
    const releases = plan({
      release: kindState([
        ["r-1", release("Fictional Alpha", "2027-01-01", "2027-04-01")],
      ]),
    });

    expect([
      lastMonth(releases, { releaseId: "r-1" }),
      lastMonth(releases, { releaseId: "r-2" }),
      lastMonth(releases, {}),
      lastMonth(releases, undefined),
      lastMonth(releases, { releaseId: "r-1" }, "live", {
        readsProjects: false,
        today,
      }),
    ]).toEqual(["2027-06", null, null, null, "2027-06"]);
    expect(
      activitySpan(
        releases,
        { releaseId: "r-1", startMonth: "2027-01" },
        "live",
        reads,
      ).ends?.end,
    ).toEqual({ field: "release", cycle: "27.2" });
  });
});

describe("a work's effort, approved and as drafts make it", () => {
  const live = { estimate: 40, lastMonth: "2027-08" };

  it("gives the drafted effort for a waiting draft of the work, or where drafts change its span", () => {
    expect([
      effortSides(live, { estimate: 60, lastMonth: "2027-08" }, true),
      effortSides(live, { ...live, lastMonth: "2027-11" }, false),
      effortSides(live, { ...live }, false),
    ]).toEqual([
      { live, drafted: { estimate: 60, lastMonth: "2027-08" } },
      { live, drafted: { ...live, lastMonth: "2027-11" } },
      { live },
    ]);
  });

  it("gives the drafted effort where drafts move only its first month or its team size", () => {
    const spanned = { ...live, firstMonth: "2027-02", team: { people: 1.5 } };

    expect([
      effortSides(spanned, { ...spanned, firstMonth: "2027-04" }, false),
      effortSides(spanned, { ...spanned, team: { people: 2 } }, false),
    ]).toEqual([
      { live: spanned, drafted: { ...spanned, firstMonth: "2027-04" } },
      { live: spanned, drafted: { ...spanned, team: { people: 2 } } },
    ]);
  });
});
