// SPDX-License-Identifier: Apache-2.0

// Tests for who People and a person's details, beside it or the Org chart, show Reporting since to,
// with the server's responses simulated: only a role sent past managers and start and end dates.

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fictionalUser, recordCell, renderApp } from "./test-support.tsx";
import {
  editAnswers,
  panel,
  peopleAnswer,
  robin,
  row,
  sasha,
  setUpEachTest,
  uma,
} from "./test-person-panel.tsx";

setUpEachTest();

// A role that sees start and end dates, but not the class past managers are in.
const datesWithoutPastManagers = () =>
  editAnswers({
    "GET /api/session": () =>
      Response.json({
        ...fictionalUser,
        permissions: ["people:view", "personal:view", "feature-teams:view"],
        settings: {
          ...fictionalUser.settings,
          dataClasses: {
            ...fictionalUser.settings.dataClasses,
            managerHistory: "confidential",
          },
        },
      }),
  });

const detailsOf = (shown: HTMLElement) =>
  [...shown.querySelectorAll("dt")].map(({ textContent }) => textContent);

describe("Reporting since", () => {
  it("is left out of People and a person's details for a role that sees dates but not past managers", async () => {
    // Given a role that sees start and end dates, but not past managers
    datesWithoutPastManagers();

    // When it opens People with someone's details
    renderApp("/people?open=E2");
    const shown = await panel("Sasha Fictional");

    // Then neither shows Reporting since, while both show the dates
    const headers = screen
      .getAllByRole("columnheader")
      .map(({ textContent }) => textContent);
    expect(headers.some((text) => text.includes("Start"))).toBe(true);
    expect(headers.some((text) => text.includes("Reporting since"))).toBe(
      false,
    );
    expect(detailsOf(shown)).toContain("Start");
    expect(detailsOf(shown)).not.toContain("Reporting since");
  });

  it("is left out of a person's details beside the Org chart for that role", async () => {
    // Given a role that sees start and end dates, but not past managers
    datesWithoutPastManagers();

    // When it opens someone's details on the Org chart
    renderApp("/org-chart?open=E2");
    const shown = await panel("Sasha Fictional");

    // Then they show the dates without Reporting since
    expect(detailsOf(shown)).toContain("Start");
    expect(detailsOf(shown)).not.toContain("Reporting since");
  });
});

// Sasha drafted to report to Uma from the day Sasha already reports to Robin from, as the server
// names the day in a draft that changes a manager even where it stays.
const managerKeepingDay = {
  ...sasha,
  manager: { id: "3", preferredName: "Uma Fictional" },
  draft: {
    action: "changed",
    changed: ["managerId", "managerFrom"],
    live: {
      managerId: "1",
      managerFrom: "2024-03-01",
      values: {},
      links: {},
    },
    state: "waiting",
    madeBy: null,
    madeAt: null,
  },
};

const dotted = (shown: HTMLElement | undefined) =>
  shown?.querySelector("[class*='dotPlace']") !== null;

describe("Reporting since beside a drafted manager", () => {
  it("is unmarked in People and the details where the draft keeps its day", async () => {
    // Given a draft that moves Sasha to another manager from the same day
    editAnswers({
      "GET /api/people": peopleAnswer([robin, managerKeepingDay, uma]),
    });

    // When People opens with Sasha's details
    renderApp("/people?open=E2");
    await panel("Sasha Fictional");

    // Then the manager is marked while Reporting since is not, in the table and the details
    expect([
      dotted(recordCell("2", "managerId")),
      dotted(recordCell("2", "managerFrom")),
      dotted(row("Reports to")),
      dotted(row("Reporting since")),
    ]).toEqual([true, false, true, false]);
  });
});
