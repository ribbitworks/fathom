// SPDX-License-Identifier: Apache-2.0

// Tests for the values planned for a later day in a person's details, which People's cells leave out.

import { within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp } from "./test-support.tsx";
import {
  answers,
  panel,
  robin,
  row,
  sasha,
  setUpEachTest,
  uma,
} from "./test-person-panel.tsx";

setUpEachTest();

describe("a person's details on today", () => {
  it("show the coming manager, Position and Has reports in grey after today's", async () => {
    // Given someone with each planned for a later day
    answers([
      robin,
      sasha,
      {
        ...uma,
        isManager: false,
        comingManager: { id: "1", preferredName: "Robin Fictional" },
        comingFrom: "2027-03-01",
        comingPositionId: "position-1",
        comingPositionFrom: "2027-03-01",
        comingIsManager: true,
        comingIsManagerFrom: "2027-03-01",
      },
    ]);

    // When their details open
    renderApp("/org-chart?open=E3");
    await panel("Uma Fictional");

    // Then each coming value follows today's
    expect(
      within(row("Reports to")).getByText("Robin Fictional from Mar 1, 2027"),
    ).toBeDefined();
    expect(
      within(row("Position")).getByText("Fictional Engineer from Mar 1, 2027"),
    ).toBeDefined();
    expect(
      within(row("Has reports")).getByText("Yes from Mar 1, 2027"),
    ).toBeDefined();
  });
});
