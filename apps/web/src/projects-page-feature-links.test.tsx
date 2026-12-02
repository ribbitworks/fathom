// SPDX-License-Identifier: Apache-2.0

// Tests of a Link to another table column on the Features and Activities pages: a linked feature
// named in its cell and in a record's details, where the name opens it, and a feature picked in a
// cell.

import { userEvent } from "@testing-library/user-event";
import { act, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { detailRow, recordCell } from "./test-support.tsx";
import {
  activity,
  answers,
  featureEditor,
  featurePlan,
  first,
  later,
  openPage,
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
