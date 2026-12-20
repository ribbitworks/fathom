// SPDX-License-Identifier: Apache-2.0

// Tests for the data classes: which classes a role sees and changes, the classes built-in details
// are kept in, who may move data between classes, what each view is missing for a role, and the
// line saying why.

import { describe, expect, it } from "vitest";
import {
  type Permission,
  roleSchema,
  startingRoles,
  withImplied,
} from "./access.ts";
import {
  classesNamedIn,
  columnClass,
  builtInColumnTiers,
  seesBuiltInColumn,
  changesHiringPlan,
  changesField,
  changesLinesOn,
  changesValuesOn,
  plansValues,
  type ClassAccess,
  type DataClasses,
  defaultClasses,
  editsClass,
  editsField,
  hiringPlanWithoutClass,
  seesClass,
  classesSeen,
  seesEmployment,
  seesPeopleOverTime,
  seesNextChange,
  seesField,
  seesHiringPlan,
  seesView,
  shownIn,
  viewsOfRole,
  whyMissing,
  whyNoListChange,
  whyNoMove,
} from "./data-classes.ts";

const personal: Permission[] = ["people:view", "personal:view"];
const everything: Permission[] = [...personal, "confidential:view"];

const access = (
  permissions: readonly Permission[],
  moved: Partial<DataClasses> = {},
): ClassAccess => ({
  permissions,
  dataClasses: { ...defaultClasses, ...moved },
});

describe("seesClass", () => {
  it.each([
    ["General, with no permissions", [], "general", true],
    ["Personal, with people", personal, "personal", true],
    ["Personal, without people", ["personal:view"], "personal", true],
    ["Personal, without it", ["people:view"], "personal", false],
    ["Confidential, with it", ["confidential:view"], "confidential", true],
    ["Confidential, without it", personal, "confidential", false],
  ] as const)("%s", (_, permissions, dataClass, expected) => {
    expect(seesClass(permissions, dataClass)).toBe(expected);
  });
});

describe("classesSeen", () => {
  it("lists the classes beyond General a role sees", () => {
    expect(classesSeen(["people:view"])).toEqual([]);
    expect(classesSeen(["personal:view", "confidential:view"])).toEqual([
      "personal",
      "confidential",
    ]);
  });
});

describe("editsClass", () => {
  it.each([
    ["General, with no permissions", [], "general", true],
    ["Personal, with it", ["personal:edit"], "personal", true],
    ["Personal, with only viewing it", personal, "personal", false],
    ["Confidential, with it", ["confidential:edit"], "confidential", true],
    ["Confidential, without it", ["personal:edit"], "confidential", false],
  ] as const)("%s", (_, permissions, dataClass, expected) => {
    expect(editsClass(permissions, dataClass)).toBe(expected);
  });
});

describe("a built-in detail's class", () => {
  it("is its default until moved", () => {
    expect(seesField(access(personal), "startDate")).toBe(true);
    expect(seesField(access(personal), "futureReorganizations")).toBe(false);
  });

  it("is where the organization moved it", () => {
    const moved = access(["people:view"], { startDate: "general" });
    expect(seesField(moved, "startDate")).toBe(true);
    expect(editsField(moved, "startDate")).toBe(true);
    expect(
      seesField(access(personal, { endDate: "confidential" }), "endDate"),
    ).toBe(false);
  });
});

describe("the classes of People's built-in columns", () => {
  it("follow their lists and the classes the organization keeps details in", () => {
    const tiers = builtInColumnTiers({
      positionTier: "personal",
      stateTier: "confidential",
      dataClasses: { ...defaultClasses, managerHistory: "general" },
    });
    expect(tiers.get("preferredName")).toBe("general");
    expect(tiers.get("positionId")).toBe("personal");
    expect(tiers.get("stateId")).toBe("confidential");
    expect(tiers.get("startDate")).toBe("personal");
    expect(tiers.get("managerFrom")).toBe("general");
    expect(tiers.has("teamName")).toBe(false);
  });
});

describe("built-in columns needing a permission of their own", () => {
  it("show Feature teams only to roles that see feature teams, and the rest to anyone", () => {
    expect(seesBuiltInColumn(["people:view"], "featureTeams")).toBe(false);
    expect(
      seesBuiltInColumn(["people:view", "feature-teams:view"], "featureTeams"),
    ).toBe(true);
    expect(seesBuiltInColumn(["people:view"], "team")).toBe(true);
  });
});

describe("what shows a built-in detail", () => {
  it("names the views needing it and People's columns holding it", () => {
    expect(shownIn("futureReorganizations")).toEqual([
      "People on future dates",
      "Org chart on future dates",
      "People grouped by manager",
      "Timelines' planned reporting lines",
    ]);
    expect(shownIn("managerHistory")).toContain("People's Reporting since");
  });

  it("names the dates and timelines that past and planned values keep from view", () => {
    expect(shownIn("pastValues")).toEqual([
      "People on other dates",
      "Org chart on other dates",
      "People on future dates",
      "Org chart on future dates",
      "Timelines' past Position, Has reports and column values",
    ]);
    expect(shownIn("plannedValues")).toEqual([
      "People on future dates",
      "Org chart on future dates",
      "People's Next change",
      "Timelines' planned Position, Has reports and column values",
    ]);
  });

  it("names the timelines that past managers, future reorganizations and feature team dates keep from view", () => {
    expect(shownIn("managerHistory")).toContain(
      "Timelines' past reporting lines",
    );
    expect(shownIn("futureReorganizations")).toContain(
      "Timelines' planned reporting lines",
    );
    expect(shownIn("featureTeamDates")).toContain(
      "Timelines' feature teams led",
    );
  });

  it("names the discussions Person discussions' class keeps from view", () => {
    expect(shownIn("personDiscussions")).toEqual([
      "Discussions of people and planned hires",
    ]);
  });

  it("names what of planned hires the hiring plan's class keeps from view", () => {
    expect(shownIn("hiringPlan")).toEqual([
      "Planned hires' target dates, drafts and history",
    ]);
  });
});

describe("changing a built-in detail", () => {
  it("needs seeing and editing its class", () => {
    expect(
      changesField(access(["people:view", "personal:view"]), "managerHistory"),
    ).toBe(false);
    expect(
      changesField(
        access(["people:view", "personal:view", "personal:edit"]),
        "managerHistory",
      ),
    ).toBe(true);
    expect(
      changesField(access([], { managerHistory: "general" }), "managerHistory"),
    ).toBe(true);
  });
});

describe("changing Position and Has reports on a day", () => {
  const today = "2026-06-15";
  const changer = [
    "people:view",
    "people:edit",
    "personal:view",
    "personal:edit",
  ] as const;

  it("needs changing people and past values' class on an earlier day", () => {
    expect(changesValuesOn(access(changer), "2026-01-01", today)).toBe(true);
    expect(
      changesValuesOn(
        access(["people:view", "personal:view", "personal:edit"]),
        "2026-01-01",
        today,
      ),
    ).toBe(false);
  });

  it("needs changing planned values' class too on a later day", () => {
    const planner = access([
      ...changer,
      "confidential:view",
      "confidential:edit",
    ]);
    expect(changesValuesOn(access(changer), "2026-07-01", today)).toBe(false);
    expect(plansValues(access(changer))).toBe(false);
    expect(changesValuesOn(planner, "2026-07-01", today)).toBe(true);
    expect(plansValues(planner)).toBe(true);
  });
});

describe("changing reporting lines on a day", () => {
  const today = "2026-06-15";
  const changer = access([
    "people:view",
    "people:edit",
    "personal:view",
    "personal:edit",
  ]);

  it("needs changing people and past managers' class on an earlier day", () => {
    expect(changesLinesOn(changer, "2026-01-01", today)).toBe(true);
    expect(
      changesLinesOn(
        access(["people:view", "personal:view", "personal:edit"]),
        "2026-01-01",
        today,
      ),
    ).toBe(false);
    expect(
      changesLinesOn(
        access(["people:view", "people:edit", "personal:view"]),
        "2026-01-01",
        today,
      ),
    ).toBe(false);
  });

  it("needs changing future reorganizations' class too on a later day", () => {
    const planner = [
      "people:view",
      "people:edit",
      "personal:view",
      "personal:edit",
      "confidential:view",
    ] as const;
    expect(changesLinesOn(changer, "2026-07-01", today)).toBe(false);
    expect(changesLinesOn(access(planner), "2026-07-01", today)).toBe(false);
    expect(
      changesLinesOn(
        access([...planner, "confidential:edit"]),
        "2026-07-01",
        today,
      ),
    ).toBe(true);
  });
});

describe("seesEmployment", () => {
  it("needs both start and end dates' classes", () => {
    expect(seesEmployment(access(personal))).toBe(true);
    expect(seesEmployment(access(personal, { endDate: "confidential" }))).toBe(
      false,
    );
    expect(seesEmployment(access([], { startDate: "general" }))).toBe(false);
  });
});

describe("seesPeopleOverTime", () => {
  it("needs past managers' class as well as start and end dates'", () => {
    expect(seesPeopleOverTime(access(personal))).toBe(true);
    expect(
      seesPeopleOverTime(access(personal, { managerHistory: "confidential" })),
    ).toBe(false);
    expect(
      seesPeopleOverTime(access(personal, { endDate: "confidential" })),
    ).toBe(false);
  });
});

describe("seesNextChange", () => {
  it("is for the roles that see planned values and people's dates", () => {
    const seeing = roleSchema.options.filter((role) =>
      // The role is one of the fixed roles.
      // eslint-disable-next-line security/detect-object-injection
      seesNextChange(access(withImplied(startingRoles[role].permissions))),
    );
    expect(seeing).toEqual([
      "project-manager",
      "engineering-manager",
      "engineering-director",
      "workforce-administrator",
      "executive",
    ]);
  });

  it("needs planned values' class and both dates' classes", () => {
    const personalOnly = startingRoles[
      "engineering-manager"
    ].permissions.filter((permission) => permission !== "confidential:view");
    expect(seesNextChange(access(personalOnly))).toBe(false);
    expect(
      seesNextChange(access(personalOnly, { plannedValues: "personal" })),
    ).toBe(true);
    expect(
      seesNextChange(
        access(personalOnly, {
          plannedValues: "personal",
          endDate: "confidential",
        }),
      ),
    ).toBe(false);
  });
});

describe("the hiring plan", () => {
  it("is seen with View Hiring plan and its class", () => {
    expect(seesHiringPlan(access(["hiring-plan:view", ...everything]))).toBe(
      true,
    );
    expect(seesHiringPlan(access(["hiring-plan:view", ...personal]))).toBe(
      false,
    );
    expect(seesHiringPlan(access(everything))).toBe(false);
    expect(
      seesHiringPlan(access(["hiring-plan:view"], { hiringPlan: "general" })),
    ).toBe(true);
  });

  it("is changed with Edit Hiring plan and Edit on its class", () => {
    const editor: Permission[] = ["hiring-plan:edit", "confidential:view"];
    expect(changesHiringPlan(access(editor))).toBe(false);
    expect(changesHiringPlan(access([...editor, "confidential:edit"]))).toBe(
      true,
    );
    expect(
      changesHiringPlan(access(["confidential:edit", "confidential:view"])),
    ).toBe(false);
    expect(
      changesHiringPlan(
        access(["hiring-plan:edit"], { hiringPlan: "general" }),
      ),
    ).toBe(true);
  });
});

describe("the hiring plan's permissions without its class", () => {
  it("say why each does nothing", () => {
    const missed = hiringPlanWithoutClass(
      access([
        "hiring-plan:view",
        "hiring-plan:edit",
        "hiring-plan:approve",
        ...personal,
      ]),
    );
    expect([...missed]).toEqual([
      [
        "hiring-plan:view",
        {
          name: "Hiring plan",
          page: "People",
          why: "Hiring plan: needs Confidential",
        },
      ],
      [
        "hiring-plan:edit",
        {
          name: "Changing the hiring plan",
          page: "People",
          why: "Changing the hiring plan: needs Edit Confidential data",
        },
      ],
      [
        "hiring-plan:approve",
        {
          name: "Approving drafts of planned hires",
          page: "People",
          why: "Approving drafts of planned hires: needs Confidential",
        },
      ],
    ]);
  });

  it("are none for a role holding the class, or with the hiring plan in General", () => {
    expect(
      hiringPlanWithoutClass(
        access(["hiring-plan:edit", "confidential:edit", ...everything]),
      ).size,
    ).toBe(0);
    expect(
      hiringPlanWithoutClass(
        access(["hiring-plan:edit"], { hiringPlan: "general" }),
      ).size,
    ).toBe(0);
  });
});

describe("why a role may not move data", () => {
  const classifier: Permission[] = [...personal, "data:classify"];

  it("allows moving between classes the role sees, with Classify data", () => {
    expect(whyNoMove(classifier, "personal", "general")).toBeUndefined();
  });

  it("needs Classify data", () => {
    expect(whyNoMove(everything, "general", "personal")).toBe(
      "Changing a class needs Classify data",
    );
  });

  it.each([
    ["the class data leaves", "confidential", "personal"],
    ["the class data enters", "general", "confidential"],
  ] as const)("needs sight of %s", (_, from, to) => {
    expect(whyNoMove(classifier, from, to)).toBe(
      "This role can't see Confidential data",
    );
  });
});

describe("why a role may not change a list", () => {
  it("allows a General list to a role that sees people", () => {
    expect(whyNoListChange(["people:view"], "general")).toBeUndefined();
  });

  it("needs sight of people for a General list, whose values are people's details", () => {
    expect(whyNoListChange(["personal:view"], "general")).toBe(
      "This role can't see people's details",
    );
  });

  it("allows a list of a class beyond General to a role that sees that class", () => {
    expect(whyNoListChange(["personal:view"], "personal")).toBeUndefined();
  });

  it("needs sight of a class beyond General", () => {
    expect(whyNoListChange(personal, "confidential")).toBe(
      "This role can't see Confidential data",
    );
  });
});

describe("whether a role sees a view", () => {
  it("does for a role that sees every class the view needs", () => {
    expect(seesView("orgChartFutureDates", access(everything))).toBe(true);
  });

  it("does not for a role missing any of them", () => {
    expect(seesView("allocations", access(["people:view"]))).toBe(false);
    expect(seesView("groupingByManager", access(personal))).toBe(false);
  });

  it("follows the classes the organization moved the view's details to", () => {
    const general = {
      startDate: "general",
      endDate: "general",
      managerHistory: "general",
      featureTeamDates: "general",
    } as const;
    expect(seesView("allocations", access([], general))).toBe(true);
    expect(
      seesView("allocations", access(personal, { endDate: "confidential" })),
    ).toBe(false);
  });

  it("shows the month grids though lead days move above the role's access", () => {
    const leadDaysAbove = access(personal, {
      featureTeamDates: "confidential",
    });
    expect(seesView("allocations", leadDaysAbove)).toBe(true);
  });
});

describe("why a view is missing", () => {
  it.each([
    ["allocations", [], "Allocation drafts and history need Personal access."],
    ["orgChartOtherDates", [], "Other dates need Personal access."],
    [
      "groupingByManager",
      personal,
      "Grouping by manager needs Confidential access.",
    ],
    ["orgChartFutureDates", personal, "Future dates need Confidential access."],
    [
      "orgChartFutureDates",
      [],
      "Future dates need Personal and Confidential access.",
    ],
  ] as const)("says it of %s", (view, permissions, expected) => {
    expect(whyMissing(view, access(permissions))).toBe(expected);
  });

  it("names the class a detail was moved to", () => {
    expect(
      whyMissing("allocations", access(personal, { endDate: "confidential" })),
    ).toBe("Allocation drafts and history need Confidential access.");
  });

  it("says nothing when the role sees the view", () => {
    expect(whyMissing("allocations", access(personal))).toBeUndefined();
  });
});

describe("the views on the pages a role reaches", () => {
  const orgChart = ["People", "Org chart"];
  const whys = (permissions: readonly Permission[], moved = {}) =>
    viewsOfRole(access(permissions, moved), orgChart).map(({ why }) => why);

  it("names each view with its page, and why the role misses it", () => {
    expect(viewsOfRole(access(personal), orgChart)).toEqual([
      { name: "People on other dates", page: "People" },
      { name: "Org chart on other dates", page: "Org chart" },
      {
        name: "People on future dates",
        page: "People",
        why: "People on future dates: needs Confidential",
      },
      {
        name: "Org chart on future dates",
        page: "Org chart",
        why: "Org chart on future dates: needs Confidential",
      },
    ]);
  });

  it("names every class a view needs, never the details kept in each", () => {
    expect(whys(["people:view"])).toEqual([
      "People on other dates: needs Personal",
      "Org chart on other dates: needs Personal",
      "People on future dates: needs Personal and Confidential",
      "Org chart on future dates: needs Personal and Confidential",
    ]);
  });

  it("follows the classes the organization moved details to", () => {
    expect(
      whys(["people:view"], {
        startDate: "general",
        endDate: "general",
        featureTeamDates: "confidential",
      })[0],
    ).toBe("People on other dates: needs Personal and Confidential");
  });

  it("leaves out views on pages the role does not reach", () => {
    expect(whys(everything)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    expect(viewsOfRole(access(everything), [])).toEqual([]);
  });

  it("needs View Allocations as well as Drafts for allocations' drafts", () => {
    const names = (permissions: readonly Permission[]) =>
      viewsOfRole(access(permissions), ["Drafts"]).map(({ name }) => name);
    expect(names(everything)).toEqual([]);
    expect(names([...everything, "feature-teams:view"])).toEqual([]);
    expect(
      names([
        ...everything,
        "allocations:view",
        "feature-teams:view",
        "people:view",
      ]),
    ).toEqual(["Allocation drafts and history"]);
  });

  it("names the permissions a view needs beyond the one opening its page, with the classes", () => {
    expect(
      viewsOfRole(access(["allocations:view"]), ["Drafts"]).find(
        ({ name }) => name === "Allocation drafts and history",
      )?.why,
    ).toBe(
      "Allocation drafts and history: needs View Feature teams, View People, and Personal",
    );
  });

  it("names grouping by manager on each page it is on, with why the role misses it there", () => {
    const pages = ["Capacity"];
    expect(
      viewsOfRole(
        access([
          ...personal,
          "allocations:view",
          "feature-teams:view",
          "people:view",
        ]),
        pages,
      )
        .filter(({ name }) => name.endsWith("grouped by manager"))
        .map(({ page, why }) => [page, why]),
    ).toEqual([["Capacity", "People grouped by manager: needs Confidential"]]);
  });
});

describe("classesNamedIn", () => {
  it("splits a line into its words and the classes beyond General it names", () => {
    expect(
      classesNamedIn("Sees Personal and Confidential data, General too."),
    ).toEqual([
      { words: "Sees " },
      { dataClass: "personal" },
      { words: " and " },
      { dataClass: "confidential" },
      { words: " data, General too." },
    ]);
  });

  it("leaves no empty words where a line starts or ends with a class", () => {
    expect(classesNamedIn("Personal")).toEqual([{ dataClass: "personal" }]);
  });

  it("finds only whole words, and leaves a line naming none whole", () => {
    expect(classesNamedIn("Personally confidential.")).toEqual([
      { words: "Personally confidential." },
    ]);
  });
});

describe("columnClass", () => {
  it("is a column's own class, whatever its list's", () => {
    expect(
      columnClass({ visibility: "confidential" }, { visibility: "general" }),
    ).toBe("confidential");
  });

  it("is its list's class for a column with none of its own", () => {
    expect(columnClass({ visibility: null }, { visibility: "personal" })).toBe(
      "personal",
    );
  });

  it("is unknown while its list isn't", () => {
    expect(columnClass({ visibility: null }, undefined)).toBeUndefined();
  });
});
