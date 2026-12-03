// SPDX-License-Identifier: Apache-2.0

// Tests for the columns added to Schedules, with the server's responses simulated: their values in
// the table and a schedule's details, changing one there, adding a column, and giving a new schedule
// values in them.

import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  changeSetId,
  editsAll,
  openStream,
  panel,
  rowTexts,
  setUpEachTest,
  streamPath,
  streamsGrid,
} from "./test-releases-page.tsx";
import {
  fictionalMinors,
  fictionalStream,
  streamsAnswer,
} from "./test-releases.ts";
import {
  bodyOf,
  detailValue,
  featureDraft,
  fictionalUser,
  noPlanColumns,
  numberColumnDraft,
  renderApp,
  serverAnswers,
  signedIn,
} from "./test-support.tsx";

setUpEachTest();

const budget = numberColumnDraft("schedules", "f8", "Budget");
const columned = {
  ...editsAll,
  scheduleColumns: { ...noPlanColumns, fields: [budget], order: [budget.id] },
};
const budgeted = fictionalStream({
  numbers: { f8: 12 },
  draft: featureDraft({ changed: ["f8"], live: { numbers: { f8: 10 } } }),
});

describe("a column added to Schedules", () => {
  it("shows its value in the table and the details, with the live one under a drafted one", async () => {
    await openStream([budgeted], { can: columned });

    expect(rowTexts()[0]).toContain("12, Draft: changed from “10”");
    expect(detailValue("Budget", panel())).toBe(
      "12, Draft: changed from “10”10, live",
    );
  });

  it("takes a value from its pencil in a schedule's details", async () => {
    let shown = fictionalStream();
    const other = fictionalMinors({ numbers: { f8: 7 } });
    const { fetch } = await openStream([shown], {
      answers: {
        "GET /api/release-streams": () =>
          streamsAnswer([shown, other], columned)(),
        [`PUT ${streamPath}/values`]: () => {
          shown = budgeted;
          return Response.json({ stream: shown, changeSetId });
        },
      },
    });

    await userEvent.click(
      within(panel()).getByRole("button", { name: "Change Budget" }),
    );
    await userEvent.type(
      within(panel()).getByRole("textbox", { name: "Budget" }),
      "12{Enter}",
    );

    await waitFor(() => {
      expect(rowTexts()[0]).toContain("12, Draft");
    });
    expect(rowTexts()[1]).toMatch(/7$/u);
    expect(bodyOf(fetch, "PUT", `${streamPath}/values`)).toEqual([
      { numbers: { f8: 12 } },
    ]);
  });

  it("is asked for in New schedule", async () => {
    const fetch = serverAnswers({
      "GET /api/session": signedIn,
      "GET /api/release-streams": streamsAnswer([], columned),
      "POST /api/release-streams": () =>
        Response.json({ stream: budgeted, changeSetId }, { status: 201 }),
    });
    renderApp("/releases?tab=schedules");
    await streamsGrid();
    await userEvent.click(screen.getByRole("button", { name: "New schedule" }));
    const dialog = await screen.findByRole("dialog", { name: "New schedule" });

    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Fictional Majors",
    );
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Budget" }),
      "12",
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add schedule" }),
    );

    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/release-streams")).toMatchObject([
        { name: "Fictional Majors", numbers: { f8: 12 } },
      ]);
    });
  });

  it.each([
    [["configuration:view", "configuration:edit", "people:view"], true],
    [["configuration:view", "configuration:edit"], false],
    [["features:view", "features:edit", "people:view"], false],
  ])("with %j, is added through New column: %s", async (permissions, adds) => {
    serverAnswers({
      "GET /api/session": () =>
        Response.json({ ...fictionalUser, permissions }),
      "GET /api/lists": () => Response.json({ lists: [] }),
      "GET /api/release-streams": streamsAnswer([budgeted], columned),
    });
    renderApp("/releases?tab=schedules");
    await streamsGrid();

    expect(screen.queryByRole("button", { name: "New column" }) !== null).toBe(
      adds,
    );
  });

  it("is added to the table its dialog was opened for, though another tab shows since", async () => {
    const fetch = serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: [
            "features:view",
            "features:edit",
            "configuration:edit",
            "people:view",
          ],
        }),
      "GET /api/lists": () => Response.json({ lists: [] }),
      "GET /api/release-streams": streamsAnswer([budgeted], columned),
      "POST /api/releases/columns": () =>
        Response.json({ field: budget, changeSetId }, { status: 201 }),
    });
    const history = renderApp("/releases?tab=schedules");
    await streamsGrid();
    await userEvent.click(screen.getByRole("tab", { name: "Releases" }));
    const button = await screen.findByRole<HTMLButtonElement>("button", {
      name: "New column",
    });
    await waitFor(() => {
      expect(button.disabled).toBe(false);
    });
    await userEvent.click(button);
    const dialog = await screen.findByRole("dialog", { name: "New column" });
    await userEvent.type(
      within(dialog).getByRole("textbox", { name: "Name" }),
      "Theme",
    );

    act(() => {
      history.back();
    });
    await streamsGrid();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Add column" }),
    );

    await waitFor(() => {
      expect(bodyOf(fetch, "POST", "/api/releases/columns")).toHaveLength(1);
    });
  });

  it("opens a note in a panel under the schedule's details", async () => {
    const background = { ...budget, type: "note" as const, name: "Background" };
    await openStream([fictionalStream({ notes: { f8: "Fictional words" } })], {
      can: {
        ...editsAll,
        scheduleColumns: { ...noPlanColumns, fields: [background] },
      },
    });

    await userEvent.click(
      within(panel()).getByRole("button", { name: /Background/u }),
    );

    expect(
      await screen.findByRole("region", { name: /Background/u }),
    ).toBeDefined();
  });
});
