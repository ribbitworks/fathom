// SPDX-License-Identifier: Apache-2.0

// Tests for a Files column on a private page: a row's file read from the row's place, and removed
// after asking, live at once, with no way to bring it back; and the row's Files cell, which opens
// its details at the files.

import type { PrivatePage } from "@fathom/shared";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  followUps,
  pageAnswers,
  pageId,
  pagePath,
  row,
} from "./test-private-pages.ts";
import {
  bodyOf,
  recordCell,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const filesField = "30000000-0000-4000-8000-000000000003";
const rowId = "50000000-0000-4000-8000-000000000001";
const survey = {
  id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
  name: "site-survey.csv",
  type: "csv" as const,
  size: 2048,
};

const withFiles = (files: (typeof survey)[]): PrivatePage => {
  const page = followUps([
    {
      ...row(rowId, "Check offline conflicts"),
      files: { [filesField]: files },
    },
  ]);
  return {
    ...page,
    columns: [
      ...page.columns,
      {
        id: filesField,
        name: "Attachments",
        type: "files",
        listId: null,
        visibility: "general",
        multiple: true,
      },
    ],
  };
};

const open = async () => {
  const fetch = serverAnswers({
    ...pageAnswers(withFiles([survey])),
    [`PATCH ${pagePath}/rows/${rowId}`]: () =>
      Response.json({
        page: withFiles([]),
        changeSetId: "40000000-0000-4000-8000-000000000001",
      }),
  });
  renderApp(`/mine/${pageId}?open=${rowId}`);
  const panel = await screen.findByRole("region", {
    name: "Check offline conflicts",
  });
  return { fetch, panel };
};

describe("a Files column on a private page", () => {
  it("reads a row's file from the row's place", async () => {
    const { fetch, panel } = await open();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );
    await userEvent.click(
      await within(panel).findByRole("button", { name: survey.name }),
    );
    await waitFor(() => {
      expect(fetch.mock.calls.map(([url]) => url)).toContain(
        `/api/files/row/${rowId}/${filesField}/${survey.id}`,
      );
    });
  });

  it("removes a file once asked, saying it can't be brought back, live at once with no Undo", async () => {
    const { fetch, panel } = await open();
    await userEvent.click(
      await within(panel).findByRole("button", {
        name: `Actions for ${survey.name}`,
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove file…" }),
    );
    const question = await screen.findByRole("dialog", {
      name: `Remove ${survey.name}?`,
    });
    expect(
      within(question).getByText("The file can't be restored."),
    ).toBeDefined();
    await userEvent.click(
      within(question).getByRole("button", { name: "Remove" }),
    );
    await waitFor(() => {
      expect(bodyOf(fetch, "PATCH", `${pagePath}/rows/${rowId}`)).toEqual([
        { files: { [filesField]: [] } },
      ]);
    });
    await userEvent.keyboard("{Meta>}z{/Meta}");
    expect(
      fetch.mock.calls.filter(([url]) => url.startsWith("/api/undo/")),
    ).toEqual([]);
  });

  it("reads a file of a row Undo brings back only once the server has it again", async () => {
    // Given a row's details, the row removed, and an Undo the server has yet to answer
    const changeSetId = "40000000-0000-4000-8000-000000000001";
    let answerUndo: () => void = () => undefined;
    const fetch = serverAnswers({
      ...pageAnswers(withFiles([survey])),
      [`DELETE ${pagePath}/rows/${rowId}`]: () =>
        Response.json({ page: followUps([]), changeSetId }),
      [`POST /api/undo/${changeSetId}`]: () =>
        new Promise<Response>((resolve) => {
          answerUndo = () => {
            resolve(
              Response.json({
                changeSetId: "40000000-0000-4000-8000-000000000002",
              }),
            );
          };
        }),
    });
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(
      () => undefined,
    );
    renderApp(`/mine/${pageId}?open=${rowId}`);
    const panel = await screen.findByRole("region", {
      name: "Check offline conflicts",
    });
    await userEvent.click(
      within(panel).getByRole("button", {
        name: "Actions for Check offline conflicts",
      }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Remove row" }),
    );
    await screen.findByText("Removed Check offline conflicts.");
    await userEvent.keyboard("{Meta>}z{/Meta}");

    // When the row's file is chosen while the row is shown again
    await userEvent.click(
      await within(
        await screen.findByRole("region", { name: "Check offline conflicts" }),
      ).findByRole("button", { name: survey.name }),
    );

    // Then the file is read only once the Undo is saved
    const fileAddress = `/api/files/row/${rowId}/${filesField}/${survey.id}`;
    const reads = () =>
      fetch.mock.calls.filter(([url]) => url === fileAddress).length;
    expect(reads()).toBe(0);
    answerUndo();
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
  });
});

describe("a private page's Files cell", () => {
  it("opens the row's details at Add files from Enter", async () => {
    serverAnswers(pageAnswers(withFiles([survey])));
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid");
    act(() => {
      (recordCell(rowId, filesField) as HTMLElement).focus();
    });
    await userEvent.keyboard("{Enter}");
    const panel = await screen.findByRole("region", {
      name: "Check offline conflicts",
    });
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(panel).getByRole("button", { name: "Add files" }),
      );
    });
  });

  it("puts focus back on the cell as the details it opened close", async () => {
    serverAnswers(pageAnswers(withFiles([survey])));
    renderApp(`/mine/${pageId}`);
    await screen.findByRole("grid");
    const cell = recordCell(rowId, filesField) as HTMLElement;
    act(() => {
      cell.focus();
    });
    await userEvent.keyboard("{Enter}");
    await screen.findByRole("region", { name: "Check offline conflicts" });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(document.activeElement).toBe(recordCell(rowId, filesField));
    });
  });
});
