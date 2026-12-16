// SPDX-License-Identifier: Apache-2.0

// Tests for the jobs the Overview shows a role: a starting role's own, any other role's by its
// permissions, by area, each task once.

import {
  type ClassAccess,
  dataClassesSchema,
  defaultClasses,
  type Permission,
  permissionSchema,
  type Role,
  roleSchema,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { helpPage } from "./help-pages.ts";
import { headingsOf } from "./test-help-pages.ts";
import { helpPageOf, overviewJobs } from "./overview-jobs.ts";
import { overviewPlace } from "./overview-places.ts";
import { jobsFor } from "./role-jobs.ts";

const access = (permissions: readonly Permission[]): ClassAccess => ({
  permissions: withImplied(permissions),
  dataClasses: defaultClasses,
});

const allGeneral = dataClassesSchema.parse(
  Object.fromEntries(
    Object.keys(defaultClasses).map((detail) => [detail, "general"]),
  ),
);

const shown = (
  permissions: readonly Permission[],
  acting: string | null = null,
) => jobsFor(access(permissions), acting, overviewPlace);

const titles = (
  permissions: readonly Permission[],
  acting: string | null = null,
) =>
  shown(permissions, acting).flatMap(({ jobs }) =>
    jobs.map(({ title }) => title),
  );

// The key is always one of the starting roles'.
// eslint-disable-next-line security/detect-object-injection
const permissionsOf = (key: Role) => startingRoles[key].permissions;

const productManager = permissionsOf("product-manager");

type JobTasks = readonly (readonly [job: string, tasks: readonly string[]])[];

const byJob = (jobs: JobTasks) =>
  Object.fromEntries(jobs.map(([job, tasks]) => [job, [...tasks].sort()]));

const shownTasks = (
  permissions: readonly Permission[],
  acting: string | null = null,
) =>
  byJob(
    shown(permissions, acting).flatMap(({ jobs }) =>
      jobs.map(
        (job) => [job.title, job.tasks.map(({ title }) => title)] as const,
      ),
    ),
  );

// Each job on a starting role's Help page, with its tasks.
const pageTasks = (role: Role) => {
  const page = helpPage(helpPageOf(role));
  const jobs: [string, string[]][] = [];
  for (const { depth, title } of page === undefined ? [] : headingsOf(page)) {
    if (depth === 2) jobs.push([title, []]);
    else if (depth === 3) jobs.at(-1)?.[1].push(title);
  }
  return byJob(jobs.filter(([title]) => title !== "What to Know First"));
};

describe("the jobs a role is shown", () => {
  it("are all of them, in their one order, for a role holding every permission", () => {
    expect(titles(permissionSchema.options)).toEqual(
      overviewJobs.map(({ title }) => title),
    );
  });

  it("are grouped by area, in the sidebar's order, leaving out an area with none", () => {
    expect(shown(productManager).map(({ area }) => area)).toEqual([
      "Plan",
      "People",
      "Capacity",
      "Drafts",
      "History",
    ]);
    expect(
      shown(productManager, "product-manager").map(({ area }) => area),
    ).toEqual(["Plan", "Drafts"]);
  });

  it("show a role holding every permission every task, so no tag names a place nobody opens", () => {
    const tasks = shown(permissionSchema.options).flatMap(({ jobs }) =>
      jobs.flatMap((job) => job.tasks.map(({ title }) => title)),
    );
    expect(tasks).toEqual(
      overviewJobs.flatMap((job) => job.tasks.map(({ title }) => title)),
    );
  });

  it.each(roleSchema.options)(
    "are exactly the %s's own, job for job and task for task, as its Help page holds them",
    (key) => {
      const own = pageTasks(key);
      expect(Object.keys(own).length).toBeGreaterThan(0);
      expect(shownTasks(permissionsOf(key), key)).toEqual(own);
    },
  );

  it("leave planning to the Project Manager, though the Product Manager may do it too", () => {
    const planning = [
      "Update Projects and Proposals",
      "Scope Projects and Proposals",
      "Move Work",
      "Plan Releases",
    ];
    expect(titles(permissionsOf("project-manager"), "project-manager")).toEqual(
      expect.arrayContaining(planning),
    );
    const own = titles(productManager, "product-manager");
    expect(planning.filter((title) => own.includes(title))).toEqual([]);
  });

  it("are every one its permissions allow for a copy of a starting role, which has no Help page", () => {
    const copied = titles(productManager, null);
    expect(copied).toEqual(titles(productManager));
    expect(copied).toEqual(
      expect.arrayContaining(["Plan Features", "Plan Releases", "Move Work"]),
    );
  });

  it("add, for a starting role given a permission, only the tasks that permission allows", () => {
    // Given a Product Manager whose role now edits configuration too
    const before = shownTasks(productManager, "product-manager");
    const after = shownTasks(
      [...productManager, "configuration:edit"],
      "product-manager",
    );
    expect(after).toEqual({
      ...before,
      "Set Up Lists": [
        "Add Choices",
        "Make a List",
        "Rename Statuses",
        "Retire a Choice",
      ],
      // Adding a schedule needs nothing the role didn't start with, so it stays off.
      "Set Working Time and Cycles": ["Set Hours and Working Days"],
    });
  });

  it("drop a starting role's own job once its permissions no longer allow it", () => {
    expect(titles(["features:edit", "people:view"], "product-manager")).toEqual(
      ["Plan Features", "Update Features"],
    );
    expect(titles(["people:view"], "product-manager")).toEqual([]);
  });

  it("are only what a custom role's permissions allow", () => {
    // Given a role that edits and approves the plan and sees people, with nothing on features
    expect(
      titles(["plan:view", "plan:edit", "plan:approve", "people:view"]),
    ).toEqual([
      "Plan Features",
      "Update Projects and Proposals",
      "Move Work",
      "Look at a Project",
      "Find Someone",
      "Look at Teams",
      "Approve or Reject Drafts",
      "Follow Changes",
    ]);
    expect(titles(["plan:view"])).toEqual([
      "Look at a Project",
      "Follow Changes",
    ]);
  });

  it("hold only the tasks a custom role's permissions allow, in a job either permission opens", () => {
    expect(shownTasks(["plan:view", "plan:edit"])["Plan Features"]).toEqual([
      "Add a Customer",
    ]);
  });

  it("leave a starting role's own as they are when a class change opens more to it", () => {
    // Given every detail in General, so any role that sees people sees the Org chart's other dates
    const open = (acting: string | null) =>
      jobsFor(
        { ...access(permissionsOf("feature-lead")), dataClasses: allGeneral },
        acting,
        overviewPlace,
      )
        .flatMap(({ jobs }) => jobs)
        .flatMap(({ tasks }) => tasks.map(({ title }) => title));
    expect(open(null)).toContain("See Another Date");
    expect(open("feature-lead")).not.toContain("See Another Date");
  });

  it("are none for a role with no permission", () => {
    expect(shown([])).toEqual([]);
  });

  it("show each task once, under the first job shown that has it", () => {
    const tasks = shown(permissionSchema.options).flatMap(({ jobs }) =>
      jobs.flatMap((job) => job.tasks.map(({ title }) => title)),
    );
    expect(
      tasks.filter((title, index) => tasks.indexOf(title) !== index),
    ).toEqual([]);
  });

  it("leave out a task whose place the role doesn't open, and a job left with none", () => {
    const tied = shown(["plan:view", "plan:edit"])
      .flatMap(({ jobs }) => jobs)
      .find(({ title }) => title === "Scope Projects and Proposals");
    expect(tied).toBeUndefined();
    const moved = shown(["plan:view", "plan:edit"])
      .flatMap(({ jobs }) => jobs)
      .find(({ title }) => title === "Move Work");
    expect(moved?.tasks.map(({ title }) => title)).toEqual([
      "Move a Milestone",
    ]);
  });
});

describe("a job's place and Help", () => {
  const jobOf = (
    permissions: readonly Permission[],
    title: string,
    acting: string | null = null,
  ) =>
    shown(permissions, acting)
      .flatMap(({ jobs }) => jobs)
      .find((job) => job.title === title);

  it("is its own page when the role opens it and a task shown is done there, otherwise its first task's", () => {
    expect(jobOf(productManager, "Move Work")?.where.item.label).toBe(
      "Features",
    );
    expect(
      jobOf(["plan:view", "plan:edit"], "Move Work")?.where.item.label,
    ).toBe("Projects");
    expect(
      jobOf(
        ["configuration:view", "configuration:edit"],
        "Set Working Time and Cycles",
      )?.where.item.label,
    ).toBe("Planning settings");
  });

  it("is the acting role's own Help page where it has the heading, otherwise the first that does", () => {
    expect(
      jobOf(productManager, "Approve or Reject Drafts", "project-manager")
        ?.help,
    ).toBe("project-manager");
    expect(jobOf(productManager, "Approve or Reject Drafts")?.help).toBe(
      "product-manager",
    );
  });
});

describe("a part's link", () => {
  it.each([
    ["Drafts", "To decide", "/drafts", { tab: "decide" }],
    ["Capacity", "People", "/capacity", { mode: "people" }],
    ["Capacity", "Features", "/capacity", { mode: "features" }],
    ["Projects", "Customers", "/projects", { tab: "customers" }],
    ["Org chart", "Feature teams", "/org-chart", { teams: "feature" }],
    ["Releases", "Schedules", "/releases/{-$streamId}", { tab: "schedules" }],
    ["People", "Metrics", "/people", { breakdown: [] }],
  ])("opens %s › %s on its part", (page, part, to, search) => {
    const where = overviewPlace(access(permissionSchema.options))({
      page,
      part,
    });
    expect(where?.link).toMatchObject({ to, search });
  });

  it("leaves out a part the role doesn't open, though it opens the page", () => {
    expect(
      overviewPlace(access(["plan:view"]))({
        page: "Drafts",
        part: "To decide",
      }),
    ).toBeUndefined();
  });
});
