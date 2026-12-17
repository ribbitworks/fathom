// SPDX-License-Identifier: Apache-2.0

// The fictional allocations, org chart and accounts the Capacity page's tests open it with.

import {
  type Allocations,
  type FeatureTeams,
  type OrgChart,
  startingPlanningSettings,
} from "@fathom/shared";
import { act, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, vi } from "vitest";
import { streamsAnswer } from "./test-releases.ts";
import {
  fictionalTeamMonths,
  fictionalUser,
  mobile,
  monthsUrl,
  recordCell,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

// The feature teams, as the Features tab names their leads.
export const featureTeams: FeatureTeams = {
  teams: [
    {
      ...mobile,
      keyNumber: 1,
      leadId: "p-blair",
      members: [],
      names: {},
    },
  ],
};

export const allocations: Allocations = {
  allocations: [
    {
      id: "a-1",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-checkout",
      activityId: null,
      months: { "2027-03": 50, "2027-05": null },
    },
    {
      id: "a-2",
      personId: null,
      plannedHireId: "h-tester",
      featureId: "f-checkout",
      activityId: null,
      months: { "2027-04": 100 },
    },
  ],
  features: [
    {
      id: "f-checkout",
      name: "Checkout",
      meaning: "in-progress",
      colour: null,
    },
  ],
  activities: [],
};

export const chart: OrgChart = {
  people: [
    {
      id: "p-blair",
      keyNumber: 1,
      preferredName: "Blair Fictional",
      employeeId: null,
      position: null,
      teamName: null,
      teamColour: null,
      managerId: null,
    },
    {
      id: "h-tester",
      keyNumber: 1,
      preferredName: "Payments tester",
      employeeId: null,
      position: null,
      teamName: null,
      teamColour: null,
      managerId: "p-blair",
      planned: { expected: "2027-04" },
    },
  ],
  drafted: [],
};

// What Capacity's tabs read: allocations, the feature teams' months and the org chart's planned hires, with
// the Personal details they need.
export const seesAllocations = [
  "allocations:view",
  "feature-teams:view",
  "people:view",
  "personal:view",
];

export const session = (permissions: readonly string[]) => () =>
  Response.json({ ...fictionalUser, permissions });

// Capacity on the tab the search names, or People.
export function openAllocations(
  search = "",
  {
    permissions = [
      ...seesAllocations,
      "confidential:view",
      "configuration:view",
    ],
    allocationsAnswer = () => Response.json(allocations),
    tab = "people",
    more = {},
  }: {
    permissions?: readonly string[];
    allocationsAnswer?: () => Response;
    // What else the server answers, such as the plan's work for allocating.
    more?: Parameters<typeof serverAnswers>[0];
    // The tab the address names when the search names none, if any.
    tab?: string | null;
  } = {},
) {
  serverAnswers({
    "GET /api/session": session(permissions),
    [monthsUrl]: () => Response.json(fictionalTeamMonths),
    "GET /api/allocations": allocationsAnswer,
    "GET /api/org-chart": () => Response.json(chart),
    "GET /api/feature-teams": () => Response.json(featureTeams),
    "GET /api/planning-settings": () => Response.json(startingPlanningSettings),
    "GET /api/release-streams": streamsAnswer([]),
    ...more,
  });
  const tabbed =
    search.includes("mode=") || tab === null
      ? search
      : `${search === "" ? "?" : `${search}&`}mode=${tab}`;
  return renderApp(`/capacity${tabbed}`);
}

export const grid = () =>
  screen.findByRole("grid", { name: "Allocations by month" });

export const address = (history: ReturnType<typeof renderApp>) =>
  decodeURIComponent(history.location.search);

// The editor open over a month's cell, named by its row and month, and the lines it lists.
export const editor = (name: string) => screen.findByRole("group", { name });

export const linesOf = (group: HTMLElement) =>
  within(within(group).getAllByRole("listbox")[0] as HTMLElement)
    .getAllByRole("option")
    .map((line) => line.textContent);

// The bodies sent to save a month's changes.
export const sentChanges = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(
      ([url, init]) =>
        url === "/api/allocations/change-sets" && init?.method === "POST",
    )
    .map(([, init]) => JSON.parse(init?.body as string) as unknown);

export const focusCell = (row: string, month: string) => {
  const cell = recordCell(row, month) as HTMLElement;
  act(() => {
    cell.focus();
  });
  return cell;
};

// No editor opens in a cell: the pencil, shown wherever one can open from any key, is absent.
export async function noEditorIn(row: string, month: string) {
  await userEvent.hover(recordCell(row, month) as HTMLElement);
  expect(screen.queryByRole("button", { name: /^Change / })).toBeNull();
  expect(
    screen.queryByRole("group", { name: /, [A-Z][a-z]{2} \d{4}$/u }),
  ).toBeNull();
}
