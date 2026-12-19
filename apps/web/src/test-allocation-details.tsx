// SPDX-License-Identifier: Apache-2.0

// The fictional allocations an allocation's details on Capacity's Allocations are tested with, and
// the ways its tests open the page and the details.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { vi } from "vitest";
import type { Allocations } from "@fathom/shared";
import {
  allocations,
  grid,
  openAllocations,
  seesAllocations,
} from "./test-capacity.tsx";
import { noStreams } from "./test-drafts-page.tsx";
import {
  activity,
  choices,
  feature,
  plan,
  teamId,
} from "./test-projects-page.tsx";
import { bodyOf, fictionalTeamMonths, monthsUrl } from "./test-support.tsx";

// Casey's allocated work in the fictional allocations, as the plan lists it.
const checkout = {
  ...feature("Checkout", null),
  id: "f-checkout",
  featureTeamId: teamId,
};
const offlineSync = { ...feature("Offline Sync", null), id: "f-sync" };
const hardening = activity({
  id: "act-hardening",
  name: "Hardening",
  releaseId: "30000000-0000-4000-8000-000000000001",
});
export const allocates = [...seesAllocations, "allocations:edit", "plan:view"];

export const waiting = {
  state: "waiting" as const,
  madeBy: "Engineering Manager",
  madeAt: null,
};

// Beside Casey on Checkout: Payments tester drafted onto Hardening from April; Casey on Hardening
// since last year; Casey on Offline Sync last year, ended; and Casey on work no longer in the plan,
// drafted to be taken off.
export const more: Allocations = {
  ...allocations,
  allocations: [
    allocations.allocations[0] as Allocations["allocations"][number],
    {
      id: "a-hardening",
      personId: null,
      plannedHireId: "h-tester",
      featureId: null,
      activityId: "act-hardening",
      months: {},
      draft: { ...waiting, action: "created", months: { "2027-04": 50 } },
    },
    {
      id: "a-casey-hardening",
      personId: "p-casey",
      plannedHireId: null,
      featureId: null,
      activityId: "act-hardening",
      months: { "2026-06": 75 },
    },
    {
      id: "a-sync",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-sync",
      activityId: null,
      months: { "2026-06": 25, "2026-09": null },
    },
    {
      id: "a-gone",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-gone",
      activityId: null,
      months: { "2027-01": 25 },
      draft: { ...waiting, action: "deleted", months: {} },
    },
  ],
  features: [
    ...allocations.features,
    {
      id: "f-sync",
      name: "Offline Sync",
      meaning: "in-progress",
      colour: null,
    },
    {
      id: "f-gone",
      name: "Retired Work",
      meaning: "in-progress",
      colour: null,
    },
  ],
  activities: [
    {
      id: "act-hardening",
      name: "Hardening",
      meaning: "in-progress",
      colour: null,
    },
  ],
};

export const open = (
  permissions: readonly string[] = allocates,
  {
    answer = allocations,
    saved = () => Response.json({ changeSetId: crypto.randomUUID() }),
    search = "",
    months = () => Response.json(fictionalTeamMonths),
    projects = () =>
      Response.json(
        plan({
          features: [checkout, offlineSync],
          activities: [hardening],
        }),
      ),
  }: {
    answer?: Allocations;
    saved?: () => Response | Promise<Response>;
    search?: string;
    // The plan's work to allocate to, as the server answers it.
    projects?: () => Response | Promise<Response>;
    // People's months, as the server answers them.
    months?: () => Response | Promise<Response>;
  } = {},
) =>
  openAllocations(search, {
    permissions,
    allocationsAnswer: () => Response.json(answer),
    more: {
      "GET /api/projects": projects,
      [monthsUrl]: months,
      "GET /api/projects/choices": choices,
      "GET /api/release-streams": noStreams,
      "GET /api/unpublished": () => Response.json({ changes: [] }),
      "PUT /api/last-views/capacity": () => new Response(null, { status: 204 }),
      "POST /api/allocations/changes": saved,
    },
  });

export const rowOf = (name: string) =>
  screen.getAllByText(name)[0]?.closest("tr") as HTMLElement;

export const details = "Casey Fictional: Checkout";

// An allocation's details from its row's menu.
export async function fromMenu(name: string, work: string) {
  await grid();
  const [more] = within(rowOf(name)).getAllByRole("button", {
    name: `Actions for ${name}`,
  });
  await userEvent.click(more as HTMLElement);
  await userEvent.click(
    await screen.findByRole("menuitem", { name: `Show details of ${work}` }),
  );
  return screen.findByRole("region", { name: `${name}: ${work}` });
}

// Casey's Checkout details, from a click on the line in the current month.
export async function openDetails() {
  await grid();
  const [line] = await screen.findAllByRole("button", {
    name: "Show details of Checkout",
  });
  await userEvent.click(line as HTMLElement);
  return screen.findByRole("region", { name: details });
}

export const sent = () =>
  bodyOf(vi.mocked(fetch), "POST", "/api/allocations/changes");
