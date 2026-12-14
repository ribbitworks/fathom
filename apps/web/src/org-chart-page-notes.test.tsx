// SPDX-License-Identifier: Apache-2.0

// Tests for a person's note beside the Org chart: opening it under their details, and asking before
// another person, another day or another way of drawing the chart discards it.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { renderApp } from "./test-support.tsx";
import {
  discussionAnswers,
  openButton,
  typeMessage,
} from "./test-discussions.tsx";
import {
  editAnswers,
  panel,
  row,
  session,
  setUpEachTest,
} from "./test-person-panel.tsx";

setUpEachTest();

const sashasNote = "Background for Sasha Fictional";
const noteQuestion = () =>
  screen.findByRole("dialog", { name: "Discard changes to the note?" });
const answer = async (choice: "Keep writing" | "Discard") => {
  await userEvent.click(
    within(await noteQuestion()).getByRole("button", { name: choice }),
  );
};
// The words in the Markdown box being written in, of a note or a message.
const markdownText = () =>
  screen.getByRole<HTMLTextAreaElement>("textbox", { name: "Markdown" }).value;

// Opens the Org chart at the address given, with Sasha's details and her Background note changed.
async function sashasNoteChanged(address: string) {
  const history = renderApp(address);
  await panel("Sasha Fictional");
  await changeSashasNote();
  return history;
}

async function changeSashasNote() {
  await userEvent.click(
    screen.getByRole("button", { name: "Open Background" }),
  );
  await panel(sashasNote);
  await userEvent.click(screen.getByRole("radio", { name: "Markdown" }));
  await userEvent.type(
    screen.getByRole("textbox", { name: "Markdown" }),
    " more",
  );
}

const teamsAnswer = () => Response.json({ teams: [] });

// A role that sees people and adds feature teams.
const teamEditor = session([
  "people:view",
  "people:edit",
  "feature-teams:view",
  "feature-teams:edit",
]);

const newTeam = async () => {
  await userEvent.click(screen.getByRole("button", { name: "Feature teams" }));
  await userEvent.click(
    await screen.findByRole("menuitem", { name: "New feature team" }),
  );
};

describe("a person's note beside the Org chart", () => {
  it("opens under their details", async () => {
    editAnswers();
    renderApp("/org-chart?open=E2");
    await panel("Sasha Fictional");
    await userEvent.click(
      screen.getByRole("button", { name: "Open Background" }),
    );
    expect(await panel(sashasNote)).toBeDefined();
    expect(
      screen.getByRole("region", { name: "Sasha Fictional" }),
    ).toBeDefined();
  });

  it("asks before discarding a changed note when someone else is shown", async () => {
    // Given Sasha's note changed
    editAnswers();
    await sashasNoteChanged("/org-chart?open=E2");
    // When her manager is chosen, and the note discarded
    await userEvent.click(
      within(row("Reports to")).getByText("Robin Fictional"),
    );
    await answer("Discard");
    // Then Robin's details show, and the note has closed
    expect(await panel("Robin Fictional")).toBeDefined();
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: sashasNote })).toBeNull();
    });
  });

  it("asks before an earlier month discards a changed note", async () => {
    // Given Sasha's note changed
    editAnswers();
    const history = await sashasNoteChanged("/org-chart?open=E2");
    const earlier = () =>
      userEvent.click(screen.getByRole("button", { name: "Previous month" }));
    // When the month before is chosen, and the note kept
    await earlier();
    await answer("Keep writing");
    // Then the note is as it was
    expect(markdownText()).toMatch(/ more$/);
    expect(history.location.search).not.toContain("day=");
    // When it is chosen again, and the note discarded
    await earlier();
    await answer("Discard");
    // Then the chart moves to that month
    await waitFor(() => {
      expect(history.location.search).toContain("day=");
    });
  });

  it("asks once before a day on the timeline discards a changed note, then moves the chart", async () => {
    // Given Sasha's note changed, beside her timeline
    editAnswers({
      "GET /api/feature-teams": teamsAnswer,
      "GET /api/people/2/timeline": () =>
        Response.json({
          days: [
            {
              day: "2024-03-01",
              changes: [
                {
                  field: "manager",
                  value: { id: "3", name: "Uma Fictional" },
                  was: { id: "1", name: "Robin Fictional" },
                },
              ],
            },
          ],
        }),
    });
    const history = await sashasNoteChanged("/org-chart?open=E2&timeline=true");
    // When a day on her timeline is chosen, and the note discarded
    const [day] = await screen.findAllByRole("button", {
      name: "Mar 1, 2024",
    });
    await userEvent.click(day as HTMLElement);
    await answer("Discard");
    // Then the chart moves to that day, without asking again
    await waitFor(() => {
      expect(history.location.search).toContain("day=2024-03-01");
    });
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Discard changes to the note?" }),
      ).toBeNull();
    });
  });

  it("asks before another way of drawing the chart discards a changed note", async () => {
    // Given Sasha's note changed
    editAnswers({ "GET /api/feature-teams": teamsAnswer });
    const history = await sashasNoteChanged("/org-chart?open=E2");
    const feature = () =>
      userEvent.click(screen.getByRole("radio", { name: "Feature teams" }));
    // When feature teams are chosen, and the note kept
    await feature();
    await answer("Keep writing");
    // Then the note is as it was, on the same chart
    expect(markdownText()).toMatch(/ more$/);
    expect(history.location.search).not.toContain("teams=");
    // When they are chosen again, and the note discarded
    await feature();
    await answer("Discard");
    // Then the chart draws feature teams, and the note has closed
    await waitFor(() => {
      expect(history.location.search).toContain("teams=feature");
    });
    await waitFor(() => {
      expect(screen.queryByRole("region", { name: sashasNote })).toBeNull();
    });
  });

  it("opens a new feature team beside a changed note, without asking", async () => {
    // Given Sasha's note changed beside the feature team chart, for a role that adds teams
    editAnswers({
      "GET /api/session": teamEditor,
      "GET /api/feature-teams": teamsAnswer,
    });
    await sashasNoteChanged("/org-chart?open=E2&teams=feature");
    // When a new team is asked for
    await newTeam();
    // Then it opens, with nothing asked, and the note is as it was
    expect(
      await screen.findByRole("region", { name: "New feature team" }),
    ).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(markdownText()).toMatch(/ more$/);
  });

  it("shows a team just added without asking, keeping a note changed since the form opened", async () => {
    // Given New feature team open, then Sasha's note changed
    editAnswers({
      "GET /api/session": teamEditor,
      "GET /api/feature-teams": teamsAnswer,
      "POST /api/feature-teams": () =>
        Response.json({
          id: "00000000-0000-4000-8000-0000000000c3",
          changeSetId: null,
        }),
    });
    const history = renderApp("/org-chart?open=E2&teams=feature");
    await panel("Sasha Fictional");
    await newTeam();
    const form = await screen.findByRole("region", {
      name: "New feature team",
    });
    await changeSashasNote();
    // When the team is added
    await userEvent.type(
      within(form).getByRole("textbox", { name: "Name" }),
      "Fictional Beacon",
    );
    await userEvent.click(within(form).getByRole("button", { name: "Add" }));
    // Then it is shown, its form closed, with nothing asked, and the note is as it was
    await waitFor(() => {
      expect(history.location.search).toContain(
        "featureTeam=00000000-0000-4000-8000-0000000000c3",
      );
    });
    expect(
      screen.queryByRole("region", { name: "New feature team" }),
    ).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(markdownText()).toMatch(/ more$/);
  });

  it("keeps a changed note while the chart's view is saved, then applied", async () => {
    // Given Sasha's note changed, at three levels
    const savedId = "00000000-0000-4000-8000-0000000000c2";
    editAnswers({
      "GET /api/views/org-chart": () => Response.json([]),
      "POST /api/views/org-chart": () =>
        Response.json(
          {
            view: {
              id: savedId,
              name: "Fictional levels",
              scope: "personal",
              definition: { choices: { levels: "3" } },
              canChange: true,
              canShare: false,
            },
            changeSetId: null,
          },
          { status: 201 },
        ),
    });
    const history = await sashasNoteChanged("/org-chart?open=E2&levels=3");
    // When the view is saved
    await userEvent.click(
      await screen.findByRole("button", { name: "Views, changed" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Save view…" }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Save view" });
    await userEvent.type(
      within(dialog).getByRole("textbox"),
      "Fictional levels{Enter}",
    );
    // Then it is applied, with nothing asked, and the note is as it was
    await waitFor(() => {
      expect(history.location.search).toContain(`view=${savedId}`);
    });
    expect(
      screen.queryByRole("dialog", { name: "Discard changes to the note?" }),
    ).toBeNull();
    expect(markdownText()).toMatch(/ more$/);
  });

  it("keeps a message being written when the chart is drawn another way", async () => {
    // Given a message being written in Sasha's discussion
    discussionAnswers();
    const history = renderApp("/org-chart?open=E2");
    await panel("Sasha Fictional");
    await waitFor(() => {
      expect(openButton()).toBeDefined();
    });
    await userEvent.click(openButton());
    await typeMessage("Fictional words");
    // When feature teams are chosen
    await userEvent.click(screen.getByRole("radio", { name: "Feature teams" }));
    // Then the chart draws them, with nothing asked, and the message is still being written
    await waitFor(() => {
      expect(history.location.search).toContain("teams=feature");
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(markdownText()).toBe("Fictional words");
  });
});
