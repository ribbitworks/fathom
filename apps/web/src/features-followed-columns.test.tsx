// SPDX-License-Identifier: Apache-2.0

// Tests of columns on the Features page worked out from another: a lookup's words of the linked
// feature, and both a lookup and a calculated column in a feature's details, marked by a draft
// changing the column they follow.

import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { detailRow, featureDraft, recordCell } from "./test-support.tsx";
import {
  answers,
  featureEditor,
  featurePlan,
  first,
  later,
  openPage,
  type Plan,
  second,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const column = {
  keyNumber: 1,
  listId: null,
  visibility: "general" as const,
  linkedTable: "features" as const,
  multiple: false,
  required: false,
};
const dependsOn = {
  ...column,
  id: "10000000-0000-4000-8000-0000000000d1",
  name: "Fictional Depends On",
  type: "record" as const,
};
const dependsOnName = {
  ...column,
  id: "10000000-0000-4000-8000-0000000000d2",
  name: "Fictional Depends On Name",
  type: "lookup" as const,
  lookupVia: dependsOn.id,
  lookupShows: "name",
};

const planWith = (laterFeature: Plan["features"][number]) =>
  featurePlan({
    features: [laterFeature, second, first],
    featureColumns: {
      fields: [dependsOn, dependsOnName],
      order: ["name", dependsOn.id, dependsOnName.id],
      lists: [],
    },
  });

describe("a lookup on Features", () => {
  it("shows the linked feature's name in its cell", async () => {
    await openPage(
      "/features",
      planWith({ ...later, linked: { [dependsOn.id]: [first.id] } }),
      answers,
      featureEditor,
    );
    expect(recordCell(later.id, dependsOnName.id)?.textContent).toBe(
      first.name,
    );
    expect(recordCell(second.id, dependsOnName.id)?.textContent).toBe("");
  });

  it("is marked in a feature's details by a draft changing its Record column, with its Live line", async () => {
    // Given a feature whose draft links another feature in place of the live one
    await openPage(
      `/features?open=${later.id}`,
      planWith({
        ...later,
        linked: { [dependsOn.id]: [second.id] },
        draft: featureDraft({
          changed: [dependsOn.id],
          live: { linked: { [dependsOn.id]: [first.id] } },
        }),
      }),
      answers,
      featureEditor,
    );
    // When its details are open
    const details = await screen.findByRole("region", { name: later.name });
    // Then the lookup shows the drafted feature's name, with the live one's on its Live line
    const row = detailRow(dependsOnName.name, details);
    expect(row.textContent).toContain(second.name);
    expect(within(row).getByText(", live")).toBeDefined();
    expect(row.textContent).toContain(first.name);
  });
});

const awarded = {
  ...column,
  id: "10000000-0000-4000-8000-0000000000d3",
  name: "Fictional Awarded",
  type: "date" as const,
  linkedTable: null,
};
const kickOff = {
  ...column,
  id: "10000000-0000-4000-8000-0000000000d4",
  name: "Fictional Kick-off",
  type: "calculated_date" as const,
  linkedTable: null,
  calculation: {
    start: { column: awarded.id },
    add: { length: { amount: 1, unit: "wk" as const } },
  },
};

describe("a calculated column on Features", () => {
  it("is marked in a feature's details by a draft changing its start, with its Live line", async () => {
    // Given a feature whose draft moves the day its calculated column starts from
    await openPage(
      `/features?open=${later.id}`,
      featurePlan({
        features: [
          {
            ...later,
            days: { [awarded.id]: "2027-03-01" },
            draft: featureDraft({
              changed: [awarded.id],
              live: { days: { [awarded.id]: "2027-02-01" } },
            }),
          },
          second,
          first,
        ],
        featureColumns: {
          fields: [awarded, kickOff],
          order: ["name", awarded.id, kickOff.id],
          lists: [],
        },
      }),
      answers,
      featureEditor,
    );
    // When its details are open
    const details = await screen.findByRole("region", { name: later.name });
    // Then the calculated column shows the drafted day, with the live one on its Live line
    const row = detailRow(kickOff.name, details);
    expect(row.textContent).toContain("Mar 7, 2027");
    expect(within(row).getByText(", live")).toBeDefined();
    expect(row.textContent).toContain("Feb 7, 2027");
  });
});
