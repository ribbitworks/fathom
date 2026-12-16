// SPDX-License-Identifier: Apache-2.0

// The Overview's jobs: each job and task on the starting roles' Help pages, by its heading, with the
// area it shows under, what it needs, where it's done and the role pages that hold it.

import type { ClassifiedView, Permission, Role } from "@fathom/shared";

export const overviewAreas = [
  "Plan",
  "People",
  "Capacity",
  "Administration",
  "Drafts",
  "History",
] as const;

export type OverviewArea = (typeof overviewAreas)[number];

// What a job or task needs: a permission, either of several, a permission to approve any kind of
// draft, one that shows any data the change history records, or a view needing classified details.
export type Need =
  | Permission
  | readonly Permission[]
  | "approve:any"
  | "view:any"
  | { view: ClassifiedView };

// A sidebar page by its name, and a part of it that needs no record, such as a tab.
export interface PlaceName {
  page: string;
  part?: string;
}

export const helpPageOf = (role: Role): string =>
  `working-as-${/^[aeiou]/u.test(role) ? "an" : "a"}-${role}`;

// The role pages that hold a heading, the first the one its Help link goes to for a role whose own
// page doesn't.
export type HelpPages = readonly [Role, ...Role[]];

export interface TaskTag {
  title: string;
  // What it needs beyond its job's, and beyond opening its place.
  needs?: readonly Need[];
  place: PlaceName;
  // The role pages that hold it, when not its job's.
  help?: HelpPages;
}

export interface JobTag {
  title: string;
  area: OverviewArea;
  needs: readonly Need[];
  place: PlaceName;
  help: HelpPages;
  tasks: readonly TaskTag[];
}

const on = (page: string, part?: string): PlaceName =>
  part === undefined ? { page } : { page, part };

// In the one order every role sees them: areas as the sidebar has them, then in each area the jobs
// that change data before those that only read.
export const overviewJobs: readonly JobTag[] = [
  {
    title: "Plan Features",
    area: "Plan",
    needs: [["features:edit", "plan:edit"]],
    place: on("Features"),
    help: ["product-manager", "project-manager"],
    tasks: [
      {
        title: "Add a Feature",
        needs: ["features:edit"],
        place: on("Features"),
        help: ["product-manager"],
      },
      {
        title: "Add a Customer",
        needs: ["plan:edit"],
        place: on("Projects", "Customers"),
        help: ["product-manager"],
      },
      {
        title: "Choose a Feature's Customers",
        needs: ["features:edit", "plan:edit"],
        place: on("Features"),
        help: ["product-manager"],
      },
      {
        title: "Set Needed By",
        needs: ["features:edit"],
        place: on("Features"),
        help: ["product-manager"],
      },
      {
        title: "Choose the Target Cycle",
        needs: ["features:edit"],
        place: on("Features"),
        help: ["project-manager"],
      },
      {
        title: "Add a Column to Features",
        needs: ["features:edit", "people:view"],
        place: on("Features"),
        help: ["product-manager"],
      },
      {
        title: "Add a Column to Activities",
        needs: ["features:edit", "people:view"],
        place: on("Activities"),
        help: ["product-manager"],
      },
    ],
  },
  {
    title: "Update Features",
    area: "Plan",
    needs: ["features:edit"],
    place: on("Features"),
    help: ["feature-lead", "product-manager"],
    tasks: [
      { title: "Change a Feature's Status", place: on("Features") },
      {
        title: "Describe a Feature",
        place: on("Features"),
        help: ["product-manager"],
      },
      {
        title: "Write a Note",
        place: on("Features"),
        help: ["feature-lead"],
      },
    ],
  },
  {
    title: "Update Projects and Proposals",
    area: "Plan",
    needs: ["plan:edit"],
    place: on("Projects"),
    help: ["project-manager"],
    tasks: [
      { title: "Add Proposals and Projects", place: on("Projects") },
      { title: "Change a Proposal's Status", place: on("Projects") },
      { title: "Add or Change Milestones", place: on("Projects") },
      {
        title: "Add a Column to Proposals",
        needs: ["people:view"],
        place: on("Projects"),
      },
    ],
  },
  {
    title: "Scope Projects and Proposals",
    area: "Plan",
    needs: ["plan:edit"],
    place: on("Projects"),
    help: ["project-manager"],
    tasks: [
      {
        title: "Choose a Project's Features",
        needs: ["features:view"],
        place: on("Projects"),
      },
      {
        title: "Explain a Proposal's Removed Feature",
        needs: ["features:view"],
        place: on("Projects"),
      },
      {
        title: "Read Scope History",
        needs: ["features:view"],
        place: on("Projects"),
      },
      {
        title: "See a Project's Feature Statuses",
        needs: ["features:view"],
        place: on("Projects"),
      },
    ],
  },
  {
    title: "Move Work",
    area: "Plan",
    needs: [["plan:edit", "features:edit"]],
    place: on("Features"),
    help: ["project-manager"],
    tasks: [
      {
        title: "Move a Feature",
        needs: ["features:edit"],
        place: on("Features"),
      },
      {
        title: "Move a Milestone",
        needs: ["plan:edit"],
        place: on("Projects"),
      },
    ],
  },
  {
    title: "Plan Releases",
    area: "Plan",
    needs: ["features:edit"],
    place: on("Releases"),
    help: ["project-manager"],
    tasks: [
      { title: "Make a Release", place: on("Releases") },
      { title: "Write a Release's Note", place: on("Releases") },
      { title: "See a Release's Features", place: on("Releases") },
    ],
  },
  {
    title: "Estimate Features",
    area: "Plan",
    needs: ["features:edit"],
    place: on("Features"),
    help: ["engineering-manager", "feature-lead"],
    tasks: [
      { title: "Give an Estimate", place: on("Features") },
      {
        title: "Find Unstaffed Features",
        place: on("Features"),
        help: ["engineering-manager"],
      },
    ],
  },
  {
    title: "See the Plan",
    area: "Plan",
    needs: ["features:view"],
    place: on("Features"),
    help: ["team-member", "feature-lead", "executive", "engineering-manager"],
    tasks: [
      { title: "See Features by Cycle or Release", place: on("Features") },
      {
        title: "See the Board",
        place: on("Features"),
        help: ["feature-lead"],
      },
      {
        title: "See Release Dates",
        place: on("Releases"),
        help: ["team-member", "executive"],
      },
      {
        title: "Hide Drafts",
        place: on("Features"),
        help: ["executive"],
      },
    ],
  },
  {
    title: "Look at a Project",
    area: "Plan",
    needs: ["plan:view"],
    place: on("Projects"),
    help: ["team-member"],
    tasks: [
      { title: "See a Project's Details", place: on("Projects") },
      { title: "See a Project's Milestones", place: on("Projects") },
    ],
  },
  {
    title: "Plan Hiring",
    area: "People",
    needs: ["hiring-plan:edit"],
    place: on("People"),
    help: ["engineering-director", "workforce-administrator"],
    tasks: [
      { title: "Request a Hire", place: on("People") },
      { title: "Mark a Hire Approved", place: on("People") },
      { title: "Fill a Hire", place: on("People") },
    ],
  },
  {
    title: "Update People",
    area: "People",
    needs: ["people:edit"],
    place: on("People"),
    help: ["workforce-administrator", "engineering-director"],
    tasks: [
      {
        title: "Add a New Starter",
        needs: ["personal:edit"],
        place: on("People"),
        help: ["workforce-administrator"],
      },
      {
        title: "Record a Departure",
        needs: ["personal:edit"],
        place: on("People"),
      },
      { title: "Change Someone's Manager", place: on("People") },
    ],
  },
  {
    title: "Find Someone",
    area: "People",
    needs: ["people:view"],
    place: on("Org chart"),
    help: ["team-member", "feature-lead", "executive", "engineering-manager"],
    tasks: [
      { title: "Find a Person or Team", place: on("Org chart") },
      {
        title: "See Someone's Details",
        place: on("Org chart"),
        help: ["team-member", "feature-lead"],
      },
      {
        title: "Count People",
        place: on("People", "Metrics"),
        help: ["executive"],
      },
    ],
  },
  {
    title: "Look at Teams",
    area: "People",
    needs: ["people:view"],
    place: on("Org chart"),
    help: ["engineering-manager", "executive", "engineering-director"],
    tasks: [
      {
        title: "Show One Team",
        place: on("Org chart"),
        help: ["engineering-manager"],
      },
      {
        title: "See Another Date",
        needs: [{ view: "orgChartOtherDates" }],
        place: on("Org chart"),
      },
    ],
  },
  {
    title: "Staff Feature Teams",
    area: "Capacity",
    needs: ["feature-teams:edit"],
    place: on("Org chart", "Feature teams"),
    help: ["engineering-manager", "workforce-administrator", "feature-lead"],
    tasks: [
      {
        title: "Choose a Feature's Team",
        needs: ["features:edit"],
        place: on("Features"),
        help: ["engineering-manager", "feature-lead"],
      },
      {
        title: "Put Someone on a Team",
        needs: ["allocations:edit"],
        place: on("Capacity", "People"),
        help: ["engineering-manager"],
      },
      {
        title: "Check a Team's Members",
        place: on("Capacity", "Features"),
        help: ["workforce-administrator"],
      },
      {
        title: "Change a Team's Lead",
        place: on("Org chart", "Feature teams"),
      },
      {
        title: "Add, Rename or Remove a Team",
        place: on("Org chart", "Feature teams"),
      },
    ],
  },
  {
    title: "Set Working Time and Cycles",
    area: "Capacity",
    needs: [["configuration:edit", "plan:edit"]],
    place: on("Planning settings"),
    help: ["workforce-administrator"],
    tasks: [
      {
        title: "Set Hours and Working Days",
        needs: ["configuration:edit"],
        place: on("Planning settings"),
      },
      {
        title: "Add a Schedule",
        place: on("Releases", "Schedules"),
      },
    ],
  },
  {
    title: "See Who Works on What",
    area: "Capacity",
    needs: [["feature-teams:view", "allocations:view"]],
    place: on("Capacity"),
    help: ["project-manager", "executive", "feature-lead"],
    tasks: [
      {
        title: "See Each Team's People",
        place: on("Capacity", "Features"),
      },
      {
        title: "See Each Person's Work",
        place: on("Capacity", "People"),
        help: ["project-manager", "executive"],
      },
    ],
  },
  {
    title: "Check Allocations",
    area: "Capacity",
    needs: ["allocations:view"],
    place: on("Capacity", "People"),
    help: ["engineering-manager"],
    tasks: [
      { title: "Group by Feature Team", place: on("Capacity", "People") },
      {
        title: "Show Over and Under",
        place: on("Capacity", "People"),
      },
    ],
  },
  {
    title: "Set Data Classes",
    area: "Administration",
    needs: ["data:classify"],
    place: on("Data classes"),
    help: ["engineering-director", "workforce-administrator"],
    tasks: [
      { title: "See Data Classes", place: on("Data classes") },
      { title: "Change a Class", place: on("Data classes") },
    ],
  },
  {
    title: "Set Up Lists",
    area: "Administration",
    needs: ["configuration:edit"],
    place: on("Lists"),
    help: ["workforce-administrator"],
    tasks: [
      { title: "Add Choices", place: on("Lists") },
      { title: "Rename Statuses", place: on("Lists") },
      { title: "Retire a Choice", place: on("Lists") },
      { title: "Make a List", needs: ["people:view"], place: on("Lists") },
    ],
  },
  {
    title: "Set Up Roles",
    area: "Administration",
    needs: ["administration:view"],
    place: on("Roles"),
    help: ["administrator"],
    tasks: [
      { title: "See a Role's Access", place: on("Roles") },
      {
        title: "Change a Role's Access",
        needs: ["administration:edit"],
        place: on("Roles"),
      },
      {
        title: "Copy a Role",
        needs: ["administration:edit"],
        place: on("Roles"),
      },
      {
        title: "Restore a Starting Role",
        needs: ["administration:edit"],
        place: on("Roles"),
      },
    ],
  },
  {
    title: "Manage Accounts",
    area: "Administration",
    needs: ["administration:edit"],
    place: on("Accounts"),
    help: ["administrator"],
    tasks: [
      { title: "Make an Account", place: on("Accounts") },
      { title: "Change an Account's Roles", place: on("Accounts") },
      { title: "Reset a Password", place: on("Accounts") },
      { title: "Deactivate an Account", place: on("Accounts") },
    ],
  },
  {
    title: "Review Role Holders",
    area: "Administration",
    needs: ["administration:view"],
    place: on("Accounts"),
    help: ["administrator"],
    tasks: [
      { title: "Filter Accounts by Role", place: on("Accounts") },
      {
        title: "Remove Unneeded Roles",
        needs: ["administration:edit"],
        place: on("Accounts"),
      },
    ],
  },
  {
    title: "Change Application Settings",
    area: "Administration",
    needs: ["administration:edit"],
    place: on("Application settings"),
    help: ["administrator"],
    tasks: [
      { title: "Change the Time Zone", place: on("Application settings") },
      {
        title: "Set Password Rules",
        place: on("Application settings"),
      },
    ],
  },
  {
    title: "Approve or Reject Drafts",
    area: "Drafts",
    needs: ["approve:any"],
    place: on("Drafts", "To decide"),
    help: ["product-manager", "project-manager", "engineering-director"],
    tasks: [
      {
        title: "Approve Chosen Drafts",
        place: on("Drafts", "To decide"),
      },
      {
        title: "Approve a Table's Drafts",
        needs: ["features:approve"],
        place: on("Features"),
        help: ["product-manager"],
      },
      {
        title: "Check a Draft",
        place: on("Drafts", "To decide"),
        help: ["project-manager"],
      },
      {
        title: "Approve Own Drafts",
        needs: ["drafts:approve-own"],
        place: on("Drafts", "To decide"),
        help: ["engineering-director"],
      },
      {
        title: "Reject a Draft",
        place: on("Drafts", "To decide"),
      },
    ],
  },
  {
    title: "Follow Changes",
    area: "History",
    needs: ["view:any"],
    place: on("Change history"),
    help: ["executive"],
    tasks: [
      { title: "Find a Change", place: on("Change history") },
      {
        title: "Look at Administration",
        needs: ["administration:view"],
        place: on("Accounts"),
      },
    ],
  },
  {
    title: "Check Access History",
    area: "History",
    needs: ["administration:view"],
    place: on("Access history"),
    help: ["administrator", "executive"],
    tasks: [
      { title: "Find an Entry", place: on("Access history") },
      {
        title: "Check Marked Entries",
        place: on("Access history"),
        help: ["administrator"],
      },
    ],
  },
];
