// SPDX-License-Identifier: Apache-2.0

// Tests of a Record column on the Features and Activities pages: a linked feature or person named in
// its cell and in a record's details, where the name opens it, and a feature picked in a cell.

import { userEvent } from "@testing-library/user-event";
import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  detailRow,
  featureDraft,
  positions,
  recordCell,
} from "./test-support.tsx";
import {
  activity,
  answers,
  choices,
  featureEditor,
  featurePlan,
  first,
  later,
  openPage,
  ownerId,
  projectStreamId,
  rowMenu,
  saved,
  second,
  sent,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const dependsOn = {
  id: "10000000-0000-4000-8000-0000000000d1",
  keyNumber: 1,
  name: "Fictional Depends On",
  type: "record" as const,
  listId: null,
  visibility: "general" as const,
  linkedTable: "features" as const,
  multiple: false,
  required: false,
};

const start = featurePlan({
  features: [
    { ...later, linked: { [dependsOn.id]: [first.id] } },
    second,
    first,
  ],
  featureColumns: {
    fields: [dependsOn],
    order: ["name", dependsOn.id],
    lists: [],
  },
});

describe("a link column on Features", () => {
  it("names the linked feature in its cell", async () => {
    await openPage("/features", start, answers, featureEditor);
    expect(recordCell(later.id, dependsOn.id)?.textContent).toContain(
      first.name,
    );
    expect(recordCell(second.id, dependsOn.id)?.textContent).toBe("");
  });

  it("links a feature picked in a cell, by name", async () => {
    const path = `PUT /api/features/${second.id}`;
    const { fetch } = await openPage(
      "/features",
      start,
      { ...answers, [path]: saved(() => start) },
      featureEditor,
    );
    act(() => {
      (recordCell(second.id, dependsOn.id) as HTMLElement).focus();
    });
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("Fictional First{Enter}");
    await waitFor(() => {
      expect(sent(fetch, path)).toMatchObject([
        { linked: { [dependsOn.id]: [first.id] } },
      ]);
    });
  });

  it("names the linked feature in a feature's details, opening it", async () => {
    await openPage(`/features?open=${later.id}`, start, answers, featureEditor);
    const details = await screen.findByRole("region", { name: later.name });
    await userEvent.click(
      within(detailRow(dependsOn.name, details)).getByRole("button", {
        name: first.name,
      }),
    );
    expect(
      await screen.findByRole("region", { name: first.name }),
    ).toBeDefined();
  });
});

describe("a link column on Features linking to Schedules", () => {
  it("names the linked schedule in a feature's details, opening it on Releases", async () => {
    // Given a feature linking to the plan's schedule
    const schedule = {
      ...dependsOn,
      name: "Fictional Schedule",
      linkedTable: "schedules" as const,
    };
    const linking = { ...later, linked: { [schedule.id]: [projectStreamId] } };
    await openPage(
      `/features?open=${later.id}`,
      featurePlan({
        features: [linking, second, first],
        featureColumns: {
          fields: [schedule],
          order: ["name", schedule.id],
          lists: [],
        },
      }),
      answers,
      featureEditor,
    );
    const details = await screen.findByRole("region", { name: later.name });

    // When the schedule's name is followed
    await userEvent.click(
      await within(detailRow(schedule.name, details)).findByRole("button", {
        name: "Fictional Stream",
      }),
    );

    // Then Releases opens
    expect(
      await screen.findByRole("heading", { name: "Releases" }),
    ).toBeDefined();
  });
});

describe("a link column on Activities", () => {
  it("names the linked feature in an activity's details, opening it on Features", async () => {
    const forFeature = { ...dependsOn, name: "Fictional For Feature" };
    const linking = activity({ linked: { [forFeature.id]: [first.id] } });
    await openPage(
      `/activities?open=${linking.id}`,
      featurePlan({
        activities: [linking],
        activityColumns: {
          fields: [forFeature],
          order: ["name", forFeature.id],
          lists: [],
        },
      }),
      answers,
      featureEditor,
    );
    const details = await screen.findByRole("region", { name: linking.name });
    await userEvent.click(
      within(detailRow(forFeature.name, details)).getByRole("button", {
        name: first.name,
      }),
    );
    expect(
      await screen.findByRole("region", { name: first.name }),
    ).toBeDefined();
    expect(screen.getByRole("heading", { name: "Features" })).toBeDefined();
  });
});

describe("a link column on Features linking to People", () => {
  const lead = {
    ...dependsOn,
    id: "10000000-0000-4000-8000-0000000000d2",
    name: "Fictional Lead",
    linkedTable: "people" as const,
  };
  // The plan's choices, which name every person a reader of the plan may see, by name.
  const withOwner = {
    ...answers,
    "GET /api/projects/choices": async () => {
      const sent = (await choices().json()) as object;
      return Response.json({
        ...sent,
        owners: [{ id: ownerId, name: "Fictional Owner", retired: false }],
      });
    },
  };
  const leading = featurePlan({
    features: [{ ...later, linked: { [lead.id]: [ownerId] } }, second, first],
    featureColumns: { fields: [lead], order: ["name", lead.id], lists: [] },
  });

  it("names the linked person in its cell", async () => {
    await openPage("/features", leading, withOwner, featureEditor);
    expect(recordCell(later.id, lead.id)?.textContent).toBe("Fictional Owner");
  });

  it("names the linked person in a feature's details, opening them on People", async () => {
    await openPage(
      `/features?open=${later.id}`,
      leading,
      {
        ...withOwner,
        "GET /api/people": () =>
          Response.json({
            people: [
              {
                id: ownerId,
                keyNumber: 1,
                preferredName: "Fictional Owner",
                employeeId: "E1",
                positionId: "position-1",
                values: {},
              },
            ],
            fields: [],
            order: ["preferredName", "employeeId"],
          }),
        "GET /api/lists": () => Response.json({ lists: [positions] }),
      },
      [...featureEditor, "people:view"],
    );
    const details = await screen.findByRole("region", { name: later.name });
    await userEvent.click(
      within(detailRow(lead.name, details)).getByRole("button", {
        name: "Fictional Owner",
      }),
    );
    expect(
      await screen.findByRole("region", { name: "Fictional Owner" }),
    ).toBeDefined();
  });
});

describe("a feature's draft holding a link the approver can't see", () => {
  it.each([
    ["offers no decision on", true],
    ["offers a decision on", false],
  ] as const)("%s it, as the server marks it", async (_offers, holdsUnseen) => {
    await openPage(
      "/features",
      featurePlan({
        features: [
          {
            ...later,
            draft: featureDraft({
              changed: ["name"],
              ...(holdsUnseen ? { holdsUnseen: true as const } : {}),
            }),
          },
        ],
      }),
      answers,
      [...featureEditor, "features:approve"],
    );
    const menu = await rowMenu(later.name);
    expect(
      within(menu).queryByRole("menuitem", { name: /^Approve/u }) === null,
    ).toBe(holdsUnseen);
  });
});
