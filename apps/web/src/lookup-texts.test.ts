// SPDX-License-Identifier: Apache-2.0

// Tests of the words a lookup shows of each linked table's records.

import type {
  FeatureTeam,
  LinkedTable,
  Person,
  PlanChoices,
  Show,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  fieldsLookedUp,
  type LookupReads,
  lookupReadsOf,
  lookupTextsFrom,
  tablesLookedUp,
} from "./lookup-texts.ts";
import { person, site, sites } from "./test-people-grid.tsx";
import { columnsOf, size, sizes } from "./test-feature-columns.tsx";
import {
  activity,
  customer,
  milestone,
  plan,
  project,
  proposal,
} from "./test-projects-page.tsx";
import { fictionalRelease, fictionalStream } from "./test-releases.ts";
import {
  fictionalFeature,
  noPlanColumns,
  recordDraft,
} from "./test-support.tsx";

const day = "2027-02-10";

const picks: PlanChoices = {
  owners: [],
  statuses: [],
  featureStatuses: [],
  priorities: [],
  sizes: [],
  risks: [],
  featureTeams: [],
};

const team = (more: Partial<FeatureTeam> = {}): FeatureTeam => ({
  id: "t1",
  keyNumber: 1,
  name: "Fictional Harbour Team",
  leadId: "p1",
  colour: null,
  members: ["p1"],
  names: { p1: "Fictional Lead" },
  ...more,
});

const hire = person("h1", {
  kind: "planned-hire",
  preferredName: "Fictional Designer",
});

const people: Person[] = [
  person("p1", { values: { [site.id]: ["c1"] } }),
  hire,
];

const streams = [
  fictionalStream({
    id: "s1",
    name: "Fictional Majors",
    releases: [
      fictionalRelease({
        id: "r1",
        name: "Fictional Harbour",
        shipsOn: "2027-03-15",
      }),
    ],
  }),
];

const read: LookupReads = {
  people,
  peopleColumns: { fields: [site], order: [] },
  lists: [sites],
  hiresFilled: { h2: "p1", h3: "p-unseen" },
  plan: plan({
    projects: [project({ milestones: [milestone()] })],
    proposals: [proposal()],
    customers: [customer()],
    features: [
      fictionalFeature({
        id: "f1",
        targetStreamId: "s1",
        targetCycle: "2027-01-01",
        values: { [size.id]: [sizes.choices.at(0)?.id ?? ""] },
      }),
    ],
    featureColumns: columnsOf(),
    activities: [
      activity({
        id: "a1",
        releaseId: "r1",
        neededBy: "2027-04",
        estimateHours: 40,
      }),
    ],
  }),
  picks,
  streams,
  streamColumns: {
    releaseColumns: noPlanColumns,
    scheduleColumns: noPlanColumns,
  },
  teams: [
    team(),
    team({ id: "t2", name: "Fictional Leaderless", leadId: null }),
  ],
};

const words = (
  table: LinkedTable,
  shows: string,
  id: string,
  reads: LookupReads = read,
  show: Show = "both",
) => lookupTextsFrom(reads, show, day)(table, shows)?.(id);

describe("the words a lookup shows", () => {
  it("words a person's built-in and added columns as People shows them", () => {
    expect(words("people", "preferredName", "p1")).toBe("Fictional p1");
    expect(words("people", site.id, "p1")).toBe("Harbour");
  });

  it("words planned hires apart from people", () => {
    expect(words("people", "preferredName", "h1")).toBe("");
    expect(words("planned_hires", "preferredName", "h1")).toBe(
      "Fictional Designer",
    );
    expect(words("planned_hires", "preferredName", "p1")).toBe("");
  });

  it("words a filled planned hire as the person who filled it, if read", () => {
    expect(words("planned_hires", "preferredName", "h2")).toBe("Fictional p1");
    expect(words("planned_hires", "preferredName", "h3")).toBe("");
    expect(
      words("planned_hires", "preferredName", "h2", {
        ...read,
        hiresFilled: undefined,
      }),
    ).toBe("");
  });

  it("words each of the plan's tables by its own columns", () => {
    const { plan: planRead } = read;
    const projectOf = planRead?.projects.at(0);
    expect(words("features", "name", "f1")).toBe("Fictional Feature");
    expect(words("features", size.id, "f1")).toBe("Small");
    expect(words("activities", "name", "a1")).toBe("Fictional Migration");
    expect(words("projects", "name", projectOf?.id ?? "")).toBe(
      "Fictional Project",
    );
    expect(words("proposals", "name", proposal().id)).toBe(
      "Fictional Proposal",
    );
    expect(words("customers", "name", customer().id)).toBe(
      "Fictional Customer",
    );
    expect(words("milestones", "name", milestone().id)).toBe(
      "Fictional Kickoff",
    );
  });

  it("words releases and schedules, their plan's columns not at all until the plan is read", () => {
    const withoutPlan = { ...read, plan: undefined };
    expect(words("releases", "name", "r1")).toBe("Fictional Harbour");
    expect(words("releases", "activityIds", "r1")).toBe("Fictional Migration");
    expect(words("schedules", "name", "s1")).toBe("Fictional Majors");
    expect(words("releases", "name", "r1", withoutPlan)).toBe(
      "Fictional Harbour",
    );
    expect(words("releases", "activityIds", "r1", withoutPlan)).toBeUndefined();
    expect(words("schedules", "name", "s1", withoutPlan)).toBe(
      "Fictional Majors",
    );
  });

  it("words days and amounts as their table's cells show them", () => {
    expect(words("releases", "shipsOn", "r1")).toBe("Mar 15, 2027");
    expect(words("activities", "neededBy", "a1")).toBe("Apr 2027");
    expect(words("activities", "estimateHours", "a1")).toBe("40 h");
  });

  it("gives the value a column holds for a linked record, as its own cell holds it", () => {
    const valueOf = (table: LinkedTable, shows: string) =>
      lookupTextsFrom(read, "both", day)(table, shows)?.cellValue;
    expect(valueOf("activities", "neededBy")?.("a1")).toBe("2027-04");
    expect(valueOf("releases", "shipsOn")?.("r1")).toBe("2027-03-15");
    expect(valueOf("activities", "neededBy")?.("unknown")).toBeUndefined();
  });

  it("gives where a column's value falls on a timeline, for one that marks it", () => {
    const daysOf = (table: LinkedTable, shows: string, id: string) =>
      lookupTextsFrom(
        read,
        "both",
        day,
      )(table, shows)
        ?.spots?.(id)
        .map(({ first, last }) => [first, last]);
    expect(daysOf("activities", "neededBy", "a1")).toEqual([
      ["2027-04-30", "2027-04-30"],
    ]);
    expect(daysOf("releases", "shipsOn", "r1")).toEqual([
      ["2027-03-15", "2027-03-15"],
    ]);
    expect(daysOf("features", "targetCycle", "f1")).toEqual([
      ["2027-01-01", "2027-03-31"],
    ]);
    expect(daysOf("features", "targetCycle", "f-unseen")).toEqual([]);
    expect(daysOf("features", "name", "f1")).toBeUndefined();
  });

  describe("a feature's release", () => {
    const feature = (more: Parameters<typeof fictionalFeature>[0]) =>
      fictionalFeature({ targetStreamId: "s1", ...more });
    const withFeatures: LookupReads = {
      ...read,
      plan: plan({
        features: [
          feature({ id: "f1", targetCycle: "2027-01-01" }),
          feature({ id: "f2", targetCycle: "2027-04-01" }),
          feature({ id: "f3", targetStreamId: null, targetCycle: null }),
        ],
      }),
    };

    it("is worded as Features shows it: the release, the schedule when in none, and empty in Later", () => {
      const wordsIn = ["f1", "f2", "f3"].map((id) =>
        words("features", "release", id, withFeatures),
      );
      expect(wordsIn).toEqual([
        "Fictional Majors: Fictional Harbour",
        "Fictional Majors: Not released yet",
        "",
      ]);
    });

    it("falls on the day the release ships, and nowhere when in none", () => {
      const spots = lookupTextsFrom(
        withFeatures,
        "both",
        day,
      )("features", "release")?.spots;
      expect(
        ["f1", "f2", "f3"].map((id) => spots?.(id).map(({ first }) => first)),
      ).toEqual([["2027-03-15"], [], []]);
    });

    it("is marked by the draft renaming the release, as Features marks it", () => {
      const renamed: LookupReads = {
        ...withFeatures,
        streams: [
          fictionalStream({
            id: "s1",
            name: "Fictional Majors",
            releases: [
              fictionalRelease({
                id: "r1",
                name: "Fictional Quay",
                shipsOn: "2027-03-15",
                draft: recordDraft({
                  changed: ["name"],
                  live: { name: "Fictional Harbour", values: {} },
                }),
              }),
            ],
          }),
        ],
      };
      const texts = (show: Show) =>
        lookupTextsFrom(renamed, show, day)("features", "release");
      expect(texts("both")?.("f1")).toBe("Fictional Majors: Fictional Quay");
      expect(texts("both")?.draftOf?.("f1")?.draft).toMatchObject({
        action: "changed",
        state: "waiting",
      });
      expect(texts("both")?.draftOf?.("f2")).toBeUndefined();
      expect(texts("live")?.("f1")).toBe("Fictional Majors: Fictional Harbour");
      expect(texts("live")?.draftOf?.("f1")).toBeUndefined();
    });
  });

  it("words a feature team by its name and its lead's", () => {
    expect(words("feature_teams", "name", "t1")).toBe("Fictional Harbour Team");
    expect(words("feature_teams", "leadId", "t1")).toBe("Fictional Lead");
    expect(words("feature_teams", "leadId", "t2")).toBe("");
  });

  it("shows nothing for a table not read", () => {
    const texts = lookupTextsFrom({}, "both", day);
    expect(
      (
        [
          "people",
          "planned_hires",
          "features",
          "activities",
          "projects",
          "proposals",
          "customers",
          "milestones",
          "releases",
          "schedules",
          "feature_teams",
        ] as const
      ).map((table) => texts(table, "name")),
    ).toEqual(Array.from({ length: 11 }, () => undefined));
  });

  it("gives no words for a record or column it doesn't know", () => {
    const texts = lookupTextsFrom(read, "both", day);
    expect(texts("features", "name")?.("f-unknown")).toBe("");
    expect(texts("features", "unknown")?.("f1")).toBe("");
  });

  it("words the records as they are live under Live only", () => {
    // Given a project renamed by a draft, a feature and a team drafted to be added, and a team renamed
    const reads: LookupReads = {
      ...read,
      plan: plan({
        projects: [
          project({
            name: "Fictional Renamed",
            draft: recordDraft({
              changed: ["name"],
              live: { name: "Fictional Project", values: {} },
            }),
          }),
        ],
        features: [
          fictionalFeature({
            id: "f1",
            draft: recordDraft({ action: "created" }),
          }),
        ],
      }),
      teams: [
        team({
          name: "Fictional Renamed Team",
          draft: {
            ...recordDraft({ changed: ["name"] }),
            live: { name: "Fictional Harbour Team" },
          },
        }),
        team({
          id: "t3",
          name: "Fictional New Team",
          draft: { ...recordDraft({ action: "created" }), live: {} },
        }),
      ],
    };
    const projectId = project().id;
    // Then the view with drafts words them as drafted, and Live only as they are live
    expect(words("projects", "name", projectId, reads)).toBe(
      "Fictional Renamed",
    );
    expect(words("projects", "name", projectId, reads, "live")).toBe(
      "Fictional Project",
    );
    expect(words("features", "name", "f1", reads, "live")).toBe("");
    expect(words("feature_teams", "name", "t1", reads, "live")).toBe(
      "Fictional Harbour Team",
    );
    expect(words("feature_teams", "name", "t3", reads, "live")).toBe("");
    expect(words("people", "preferredName", "p1", reads, "live")).toBe(
      "Fictional p1",
    );
    expect(words("releases", "name", "r1", reads, "live")).toBe(
      "Fictional Harbour",
    );
    expect(words("schedules", "name", "s1", reads, "live")).toBe(
      "Fictional Majors",
    );
  });

  it("gives the draft of a linked record changing the column, where the view shows drafts", () => {
    // Given a project renamed by a draft, a team renamed by a private change, a person whose draft
    // changes only their Site, and one whose draft only plans a coming manager
    const reads: LookupReads = {
      ...read,
      people: [
        person("p1", {
          values: { [site.id]: ["c1"] },
          draft: recordDraft({
            changed: [site.id],
            changedBy: { [site.id]: "Fictional Lead" },
          }),
        }),
        person("p2", {
          comingFrom: "2027-03-01",
          draft: recordDraft({ changed: ["comingManagerId", "comingFrom"] }),
        }),
      ],
      plan: plan({
        projects: [
          project({
            name: "Fictional Renamed",
            draft: recordDraft({
              changed: ["name"],
              changedBy: { name: "Fictional Editor" },
              live: { name: "Fictional Project", values: {} },
            }),
          }),
        ],
      }),
      teams: [
        team({
          name: "Fictional Renamed Team",
          draft: {
            ...recordDraft({
              changed: ["name"],
              changedBy: { name: "Fictional Planner" },
              unpublished: true,
            }),
            live: { name: "Fictional Harbour Team" },
          },
        }),
      ],
    };
    const draftOf = (
      table: LinkedTable,
      shows: string,
      id: string,
      show: Show = "both",
    ) => lookupTextsFrom(reads, show, day)(table, shows)?.draftOf?.(id);
    const projectId = project().id;
    // Then each linked record's draft marks only the columns it changes, and only beside drafts
    expect(draftOf("projects", "name", projectId)?.by).toBe("Fictional Editor");
    const names = lookupTextsFrom(reads, "both", day)("projects", "name");
    expect(names?.draftOf?.(projectId)).toBe(names?.draftOf?.(projectId));
    expect(draftOf("feature_teams", "name", "t1")).toMatchObject({
      draft: { state: "waiting", unpublished: true },
      by: "Fictional Planner",
    });
    expect(draftOf("people", site.id, "p1")?.by).toBe("Fictional Lead");
    // A filled planned hire takes the draft of the person who filled it
    expect(draftOf("planned_hires", site.id, "h2")?.by).toBe("Fictional Lead");
    expect([
      draftOf("people", "preferredName", "p1"),
      // A planned value leaves today's, which a lookup shows, as it is
      draftOf("people", "managerId", "p2"),
      draftOf("feature_teams", "leadId", "t1"),
      draftOf("projects", "name", projectId, "live"),
      draftOf("feature_teams", "name", "t1", "live"),
      draftOf("projects", "name", "p-unknown"),
    ]).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    // A linked table with no draft gives no draft to look for
    expect(
      lookupTextsFrom(read, "both", day)("projects", "name")?.draftOf,
    ).toBeUndefined();
  });

  it("makes a table's words once, however often asked", () => {
    let made = 0;
    const counted: LookupReads = {
      ...read,
      get peopleColumns() {
        made += 1;
        return read.peopleColumns;
      },
    };
    const texts = lookupTextsFrom(counted, "both", day);
    expect(texts("people", "preferredName")?.("p1")).toBe("Fictional p1");
    expect(texts("people", site.id)?.("p1")).toBe("Harbour");
    expect(texts("people", site.id)?.("p1")).toBe("Harbour");
    expect(made).toBe(1);
  });

  it("words a live row's linked records as they are live", () => {
    const reads: LookupReads = {
      ...read,
      teams: [
        team({
          name: "Fictional Renamed Team",
          draft: {
            ...recordDraft({ changed: ["name"] }),
            live: { name: "Fictional Harbour Team" },
          },
        }),
      ],
    };
    const texts = lookupTextsFrom(reads, "both", day);
    expect(texts("feature_teams", "name")?.("t1")).toBe(
      "Fictional Renamed Team",
    );
    expect(texts("feature_teams", "name", true)?.("t1")).toBe(
      "Fictional Harbour Team",
    );
  });
});

describe("what a lookup reads", () => {
  it("names the tables the lookups show a column of, in a fixed order", () => {
    expect(
      tablesLookedUp([
        { type: "lookup", linkedTable: "releases" },
        { type: "record", linkedTable: "features" },
        { type: "lookup", linkedTable: "people" },
      ]),
    ).toEqual(["people", "releases"]);
  });

  it("names the reads each table is worded from", () => {
    expect(lookupReadsOf("planned_hires", "name")).toEqual(["people", "lists"]);
    expect(lookupReadsOf("milestones", "name")).toEqual([
      "plan",
      "picks",
      "streams",
    ]);
    expect(lookupReadsOf("feature_teams", "name")).toEqual(["teams"]);
  });

  it("reads the plan only for a release or schedule column worded from it", () => {
    expect(lookupReadsOf("releases", "name")).toEqual(["streams"]);
    expect(lookupReadsOf("releases", "features")).toEqual(["streams", "plan"]);
    expect(lookupReadsOf("releases", "activityIds")).toEqual([
      "streams",
      "plan",
    ]);
    expect(lookupReadsOf("schedules", "name")).toEqual(["streams"]);
    expect(lookupReadsOf("schedules", "features")).toEqual(["streams", "plan"]);
  });

  it("gives the columns added to the tables read", () => {
    const tables: LinkedTable[] = [
      "people",
      "features",
      "releases",
      "schedules",
      "feature_teams",
    ];
    expect(fieldsLookedUp(tables, read).map(({ id }) => id)).toEqual([
      site.id,
      size.id,
    ]);
    expect(fieldsLookedUp(tables, {})).toEqual([]);
  });
});
