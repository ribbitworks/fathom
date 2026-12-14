// SPDX-License-Identifier: Apache-2.0

// Tests for how the People page says how many rows the reader's role can't see, with the server's
// responses simulated.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderApp, serverAnswers, wholeText } from "./test-support.tsx";
import {
  avery,
  blake,
  listsAnswer,
  order,
  role,
  site,
  viewer,
} from "./test-people-page.tsx";

const hire = {
  ...avery,
  id: "h1",
  kind: "planned-hire" as const,
  preferredName: "",
  employeeId: "REQ-1",
  startDate: null,
  expected: "2027-01",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function openPeopleHiding(
  hiddenRows?: number,
  people: readonly object[] = [avery, blake],
) {
  serverAnswers({
    "GET /api/session": viewer,
    "GET /api/people": () =>
      Response.json({
        people,
        fields: [site, role],
        order,
        ...(hiddenRows === undefined ? {} : { hiddenRows }),
      }),
    "GET /api/lists": listsAnswer,
  });
  renderApp("/people");
}

// The count above the table, whose words the brackets split across elements.
const countReading = (words: RegExp) => screen.findByText(wholeText(words));

describe("rows hidden from the reader on People", () => {
  it("says how many after the count, with the sentence as its tip", async () => {
    // Given a reader from whom two people are hidden
    openPeopleHiding(2);

    // Then the count says so after the people it counts, and pointing at it tells the whole sentence
    await countReading(/^2 people \(2 hidden\) on /u);
    await userEvent.hover(screen.getByText("(2 hidden)"));
    expect(await screen.findByText("2 rows are hidden.")).toBeDefined();
  });

  it("keeps the hidden rows out of a search's of, saying them after it", async () => {
    // Given a reader from whom one person is hidden
    openPeopleHiding(1);
    await screen.findByText("(1 hidden)");

    // When a search narrows the rows to one
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search people" }),
      avery.preferredName,
    );

    // Then the count is of the rows the reader sees, the hidden one after it
    expect(
      await countReading(/^1 of 2 people \(1 hidden\) on /u),
    ).toBeDefined();
  });

  it("tells Metrics and the Export menu that the hidden rows are left out", async () => {
    // Given a reader from whom three people are hidden
    openPeopleHiding(3);
    await screen.findByText("(3 hidden)");

    // When Metrics opens, its foot says they aren't counted
    await userEvent.click(screen.getByRole("button", { name: "Metrics" }));
    expect(
      within(await screen.findByRole("region", { name: "Metrics" })).getByText(
        "3 hidden rows aren't counted.",
      ),
    ).toBeDefined();

    // And the Export menu's choices say they aren't exported
    await userEvent.click(screen.getByRole("button", { name: "Export" }));
    for (const name of ["CSV file", "TSV file"]) {
      expect(
        await screen.findByRole("menuitem", {
          name,
          description: "3 hidden rows aren't exported.",
        }),
      ).toBeDefined();
    }
    // Then the note under them is a menu line, not a menu heading
    expect(
      screen
        .getByText("3 hidden rows aren't exported.")
        .closest(".mantine-Menu-label"),
    ).toBeNull();
  });

  it("names the people hidden when only planned hires are shown", async () => {
    // Given a reader from whom two people are hidden, who sees only a planned hire
    openPeopleHiding(2, [hire]);

    // Then the count names the people, none shown, with the hidden ones after them
    expect(
      await countReading(/^0 people \(2 hidden\) and 1 planned hire on /u),
    ).toBeDefined();
  });

  it("says nothing when no row is hidden", async () => {
    // Given a reader who sees every row
    openPeopleHiding();
    await screen.findByRole("grid", { name: "People" });

    // Then neither the count, Metrics nor the Export menu speaks of hidden rows
    await userEvent.click(screen.getByRole("button", { name: "Metrics" }));
    await screen.findByRole("region", { name: "Metrics" });
    await userEvent.click(screen.getByRole("button", { name: "Export" }));
    await screen.findByRole("menuitem", { name: "CSV file" });
    expect(screen.queryByText(/hidden/u)).toBeNull();
  });
});
