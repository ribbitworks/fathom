// SPDX-License-Identifier: Apache-2.0

// Tests for who People and a person's details, beside it or the Org chart, show Reporting since to,
// with the server's responses simulated: only a role sent past managers and start and end dates.

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { fictionalUser, renderApp } from "./test-support.tsx";
import { editAnswers, panel, setUpEachTest } from "./test-person-panel.tsx";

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
