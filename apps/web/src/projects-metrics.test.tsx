// SPDX-License-Identifier: Apache-2.0

// Tests for Metrics on Projects' tabs breaking records down by their dates, month by month.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  breakdown,
  metrics,
  milestone,
  openPage,
  plan,
  project,
} from "./test-projects-page.tsx";

const rowNames = async () =>
  within(await metrics())
    .getAllByRole("rowheader")
    .map(({ textContent }) => textContent);

const dated = (id: string, name: string, day: string | null) =>
  project({
    id,
    name,
    externalId: null,
    dates: { first: day, last: day, nextDelivery: day },
  });

describe("Metrics on Projects' dates", () => {
  // First milestone, Last milestone and Next delivery are each made by the same column, so one
  // stands for all three.
  it("counts projects by the month of a date, in date order, then those with none", async () => {
    // Given projects dated in different months, the later one listed first, and one undated
    await openPage(
      `/projects?tab=projects&${breakdown(["first"])}`,
      plan({
        projects: [
          dated("p-none", "Fictional Undated", null),
          dated("p-june", "Fictional June", "2027-06-14"),
          dated("p-march", "Fictional March", "2027-03-02"),
        ],
      }),
    );

    // Then each month has its row, in date order, then the undated
    expect(await rowNames()).toEqual([
      "Mar 2027",
      "Jun 2027",
      "No date",
      "All",
    ]);
  });

  it("offers a milestone's Date under Break down by, counting milestones by month", async () => {
    // Given milestones in two months, on the Milestones tab with Metrics open
    await openPage(
      `/projects?tab=milestones&${breakdown([])}`,
      plan({
        projects: [
          project({
            milestones: [
              milestone({
                id: "m-june",
                name: "Fictional June",
                date: "2030-06-01",
              }),
              milestone({
                id: "m-march",
                name: "Fictional March",
                date: "2030-03-15",
              }),
            ],
          }),
        ],
      }),
    );

    // When Date is chosen under Break down by
    await userEvent.click(
      within(await metrics()).getByRole("combobox", { name: "Break down by" }),
    );
    await userEvent.click(await screen.findByRole("option", { name: "Date" }));

    // Then the milestones are counted by month, in date order
    expect(await rowNames()).toEqual(["Mar 2030", "Jun 2030", "All"]);
  });
});
