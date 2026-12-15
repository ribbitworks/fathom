// SPDX-License-Identifier: Apache-2.0

// Tests for closing a person's details in a side panel, with the server's responses simulated: where
// focus goes beside People and the org chart, and when the panel names no one the day lists.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "./test-support.tsx";
import { pageHeadingId } from "./page-header.tsx";
import {
  editAnswers,
  setUpEachTest,
  robin,
  uma,
  answers,
  panel,
  peopleAnswer,
  row,
} from "./test-person-panel.tsx";

setUpEachTest();

describe("closing a person's details", () => {
  it("closes beside People when no one has the ID", async () => {
    answers();
    const history = renderApp("/people?open=E9");
    await screen.findByText("No one has ID E9.");
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    expect(history.location.search).not.toContain("open=");
  });

  it("shows someone else, and closes, beside the org chart", async () => {
    answers();
    const history = renderApp("/org-chart?open=E2");
    await panel("Sasha Fictional");
    await userEvent.click(
      within(row("Reports to")).getByRole("button", {
        name: "Robin Fictional",
      }),
    );
    expect(await panel("Robin Fictional")).toBeDefined();
    expect(history.location.search).toContain("open=E1");
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    expect(history.location.search).not.toContain("open=");
  });

  it("puts focus on the person's name when it opens, and back on their Name cell when it closes on People", async () => {
    answers();
    renderApp("/people?open=e2");
    await panel("Sasha Fictional");
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("person-panel-title");
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("cell-2-preferredName");
    });
  });

  it("puts focus back on the person's card when it closes beside the org chart", async () => {
    answers();
    renderApp("/org-chart?open=E2");
    await panel("Sasha Fictional");
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("card-2");
    });
  });

  it("closes beside the org chart onto finding someone, when no one has the ID", async () => {
    answers();
    const history = renderApp("/org-chart?open=E9");
    await screen.findByText("No one has ID E9.");
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    expect(history.location.search).not.toContain("open=");
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("combobox", { name: "Search people and teams" }),
      );
    });
  });

  it("closes beside the org chart onto the person's card, whatever the ID's case", async () => {
    answers();
    renderApp("/org-chart?open=e2");
    await panel("Sasha Fictional");
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(
        screen.getByRole("link", { name: "Sasha Fictional" }),
      );
    });
  });
});

describe("closing the details of someone the day doesn't list", () => {
  // Sasha's details open on a day that lists only those given.
  const openOn = async (listed: object[]) => {
    editAnswers({
      "GET /api/feature-teams": () => Response.json({ teams: [] }),
      "GET /api/people?on=2019-06-03": peopleAnswer(listed),
    });
    renderApp("/people?open=E2&day=2019-06-03");
    expect(
      await screen.findByText("Not employed on Jun 3, 2019."),
    ).toBeDefined();
    expect(
      screen.getByRole("heading", { name: "Sasha Fictional" }),
    ).toBeDefined();
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
  };

  it("puts focus on the table's active cell when the day lists others", async () => {
    await openOn([robin, uma]);

    await waitFor(() => {
      expect(document.activeElement?.getAttribute("role")).toBe("gridcell");
    });
  });

  it("puts focus on the page's heading when the day lists nobody", async () => {
    await openOn([]);

    await waitFor(() => {
      expect(document.activeElement?.id).toBe(pageHeadingId);
    });
  });

  // Details opened for an ID today's People doesn't list, then closed.
  const closeUnknown = async (listed?: object[]) => {
    answers(listed);
    renderApp("/people?open=E9");
    expect(await screen.findByText("No one has ID E9.")).toBeDefined();
    await userEvent.click(
      screen.getByRole("button", { name: "Close details" }),
    );
  };

  it("puts focus on the page's heading when today lists nobody and doesn't list the person", async () => {
    await closeUnknown([]);

    await waitFor(() => {
      expect(document.activeElement?.id).toBe(pageHeadingId);
    });
  });

  it("puts focus on the table's active cell when today doesn't list the person", async () => {
    await closeUnknown();

    await waitFor(() => {
      expect(document.activeElement?.getAttribute("role")).toBe("gridcell");
    });
  });
});
