// SPDX-License-Identifier: Apache-2.0

// Tests for a milestone's files in Edit milestone: a saved file read from the milestone's place, and
// one removed after asking, saved with no Undo.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { columnsOf, lists, size } from "./test-feature-columns.tsx";
import {
  milestone,
  milestoneId,
  openPage,
  plan,
  project,
  projectId,
  saved,
  sent,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const papers = {
  ...size,
  id: "10000000-0000-4000-8000-0000000000f1",
  name: "Fictional Papers",
  type: "files" as const,
  listId: null,
  multiple: true,
  visibility: "general" as const,
  table: "milestones" as const,
};
const survey = {
  id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
  name: "site-survey.pdf",
  type: "pdf" as const,
  size: 2048,
};
const changePath = `PUT /api/projects/${projectId}/milestones/${milestoneId}`;

const open = async () => {
  const start = plan({
    projects: [
      project({
        milestones: [milestone({ files: { [papers.id]: [survey] } })],
      }),
    ],
    milestoneColumns: columnsOf([papers]),
  });
  const { fetch } = await openPage(
    `/projects?open=${projectId}`,
    start,
    { "GET /api/lists": lists, [changePath]: saved(() => start) },
    ["plan:view", "plan:edit", "people:view"],
  );
  await userEvent.click(
    await screen.findByRole("button", {
      name: "Actions for Fictional Kickoff",
    }),
  );
  await userEvent.click(await screen.findByRole("menuitem", { name: "Edit…" }));
  const dialog = await screen.findByRole("dialog", { name: "Edit milestone" });
  return { fetch, dialog };
};

const undone = (fetch: Awaited<ReturnType<typeof open>>["fetch"]) =>
  fetch.mock.calls.filter(([url]) => url.startsWith("/api/undo/"));

describe("a milestone's files in Edit milestone", () => {
  it("leave Undo to a Save that keeps every file", async () => {
    const { fetch, dialog } = await open();
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(() => {
      expect(undone(fetch)).toHaveLength(1);
    });
  });

  it("reads a saved file from the milestone's place", async () => {
    const { fetch, dialog } = await open();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: survey.name }),
    );
    await waitFor(() => {
      expect(fetch.mock.calls.map(([url]) => url)).toContain(
        `/api/files/milestone/${milestoneId}/${papers.id}/${survey.id}`,
      );
    });
  });

  it("removes a file once asked, then saves with no Undo", async () => {
    const { fetch, dialog } = await open();
    await userEvent.click(
      within(dialog).getByRole("button", {
        name: `Actions for ${survey.name}`,
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove file…" }),
    );
    await userEvent.click(
      within(
        await screen.findByRole("dialog", { name: `Remove ${survey.name}?` }),
      ).getByRole("button", { name: "Remove" }),
    );
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(sent(fetch, changePath)).toEqual([
        expect.objectContaining({ files: { [papers.id]: [] } }),
      ]);
    });
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(undone(fetch)).toEqual([]);
  });

  it("closes the Remove question alone on Esc, keeping Edit milestone", async () => {
    const { dialog } = await open();
    const actions = within(dialog).getByRole("button", {
      name: `Actions for ${survey.name}`,
    });
    await userEvent.click(actions);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove file…" }),
    );
    await screen.findByRole("dialog", { name: `Remove ${survey.name}?` });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: `Remove ${survey.name}?` }),
      ).toBeNull();
    });
    expect(screen.getByRole("dialog", { name: "Edit milestone" })).toBe(dialog);
    await waitFor(() => {
      expect(document.activeElement).toBe(actions);
    });
  });
});
