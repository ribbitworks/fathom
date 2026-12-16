// SPDX-License-Identifier: Apache-2.0

// Tests for the jobs the Overview shows a role: those its permissions allow, by area, each task once.

import {
  type ClassAccess,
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

const shown = (
  permissions: readonly Permission[],
  acting: string | null = null,
) => jobsFor(access(permissions), acting, overviewPlace(access(permissions)));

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

// Each starting role's jobs, in the order the Overview shows them.
const startingJobs: Readonly<Record<Role, readonly string[]>> = {
  "team-member": [
    "See the Plan",
    "Look at a Project",
    "Find Someone",
    "Look at Teams",
    "See Who Works on What",
    "Check Allocations",
    "Follow Changes",
  ],
  "product-manager": [
    "Plan Features",
    "Update Projects and Proposals",
    "Scope Projects and Proposals",
    "Update the Team's Features",
    "Move Work",
    "Plan Releases",
    "Estimate Features",
    "See the Plan",
    "Look at a Project",
    "Find Someone",
    "Look at Teams",
    "Set Working Time and Cycles",
    "See Who Works on What",
    "Check Allocations",
    "Approve or Reject Drafts",
    "Follow Changes",
  ],
  "feature-lead": [
    "Plan Features",
    "Update the Team's Features",
    "Move Work",
    "Plan Releases",
    "Estimate Features",
    "See the Plan",
    "Look at a Project",
    "Find Someone",
    "Look at Teams",
    "Staff Feature Teams",
    "See Who Works on What",
    "Check Allocations",
    "Follow Changes",
  ],
  "project-manager": [
    "Plan Features",
    "Update Projects and Proposals",
    "Scope Projects and Proposals",
    "Update the Team's Features",
    "Move Work",
    "Plan Releases",
    "Estimate Features",
    "See the Plan",
    "Look at a Project",
    "Find Someone",
    "Look at Teams",
    "Set Working Time and Cycles",
    "See Who Works on What",
    "Check Allocations",
    "Approve or Reject Drafts",
    "Follow Changes",
  ],
  "engineering-manager": [
    "Plan Features",
    "Update Projects and Proposals",
    "Scope Projects and Proposals",
    "Update the Team's Features",
    "Move Work",
    "Plan Releases",
    "Estimate Features",
    "See the Plan",
    "Look at a Project",
    "Find Someone",
    "Look at Teams",
    "Staff Feature Teams",
    "Set Working Time and Cycles",
    "See Who Works on What",
    "Check Allocations",
    "Follow Changes",
  ],
  "engineering-director": [
    "Plan Features",
    "Update Projects and Proposals",
    "Scope Projects and Proposals",
    "Update the Team's Features",
    "Move Work",
    "Plan Releases",
    "Estimate Features",
    "See the Plan",
    "Look at a Project",
    "Plan Hiring",
    "Update People",
    "Find Someone",
    "Look at Teams",
    "Staff Feature Teams",
    "Set Working Time and Cycles",
    "See Who Works on What",
    "Check Allocations",
    "Set Data Classes",
    "Set Up Lists",
    "Set Up Roles",
    "Review Role Holders",
    "Approve or Reject Drafts",
    "Follow Changes",
    "Check Access History",
  ],
  "workforce-administrator": [
    "See the Plan",
    "Look at a Project",
    "Plan Hiring",
    "Update People",
    "Find Someone",
    "Look at Teams",
    "Staff Feature Teams",
    "Set Working Time and Cycles",
    "See Who Works on What",
    "Check Allocations",
    "Set Data Classes",
    "Set Up Lists",
    "Follow Changes",
  ],
  executive: [
    "See the Plan",
    "Look at a Project",
    "Find Someone",
    "Look at Teams",
    "See Who Works on What",
    "Check Allocations",
    "Set Up Roles",
    "Review Role Holders",
    "Follow Changes",
    "Check Access History",
  ],
  administrator: [
    "Set Up Roles",
    "Manage Accounts",
    "Review Role Holders",
    "Change Application Settings",
    "Check Access History",
  ],
};

describe("the jobs a role is shown", () => {
  it("are all of them, in their one order, for a role holding every permission", () => {
    expect(titles(permissionSchema.options)).toEqual(
      overviewJobs.map(({ title }) => title),
    );
  });

  it("are grouped by area, in the sidebar's order, leaving out an area with none", () => {
    expect(
      shown(productManager, "product-manager").map(({ area }) => area),
    ).toEqual(["Plan", "People", "Capacity", "Drafts", "History"]);
  });

  it("read no role key: a copy of a starting role is shown the same jobs, tasks and places", () => {
    const placesOf = (acting: string | null) =>
      shown(productManager, acting).map(({ area, jobs }) => ({
        area,
        jobs: jobs.map(({ title, where, tasks }) => ({
          title,
          where: where.link,
          tasks: tasks.map((task) => [task.title, task.where.link]),
        })),
      }));
    expect(placesOf(null)).toEqual(placesOf("product-manager"));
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
    "include every job on the %s's own Help page",
    (key) => {
      const page = helpPage(helpPageOf(key));
      const own = (page === undefined ? [] : headingsOf(page))
        .filter(
          ({ depth, title }) => depth === 2 && title !== "What to Know First",
        )
        .map(({ title }) => title);
      expect(own.length).toBeGreaterThan(0);
      const seen = titles(permissionsOf(key), key);
      expect(own.filter((title) => !seen.includes(title))).toEqual([]);
    },
  );

  it.each(roleSchema.options)(
    "are exactly the %s's, as the approved design gives them",
    (key) => {
      // The key is always one of the starting roles'.
      // eslint-disable-next-line security/detect-object-injection
      expect(titles(permissionsOf(key), key)).toEqual(startingJobs[key]);
    },
  );

  it("are only what a custom role's permissions allow", () => {
    // Given a role that edits and approves the plan and sees people, with nothing on features
    expect(
      titles(["plan:view", "plan:edit", "plan:approve", "people:view"]),
    ).toEqual([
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
