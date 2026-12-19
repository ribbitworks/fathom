// SPDX-License-Identifier: Apache-2.0

// Tests for a Files column on Features: its files named in the cell and listed in a feature's
// details, added there with Undo, and removed after asking, with none; and the cell, which opens
// the details at the files, and takes a pasted screenshot.

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  addingAnswer,
  answers,
  changeSetId,
  deleted,
  first,
  newButton,
  openPage,
  type Plan,
  saved,
  sent,
  sentTo,
  sidePanel,
} from "./test-projects-page.tsx";
import { columnsOf, withColumns } from "./test-feature-columns.tsx";
import { pasting, pinToday, recordCell, screenshot } from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const attachments = {
  id: "10000000-0000-4000-8000-0000000000f1",
  keyNumber: 2,
  name: "Attachments",
  type: "files" as const,
  listId: null,
  visibility: null,
  multiple: true,
  required: false,
  table: "features" as const,
};
const survey = {
  id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
  name: "site-survey.pdf",
  type: "pdf" as const,
  size: 2048,
};
const photo = {
  id: "7c1e9d24-5a3b-4e8f-b2d6-91f0a4c3e5b7",
  name: "crane.png",
  type: "png" as const,
  size: 4,
};

const withFiles = (files: (typeof survey | typeof photo)[]) =>
  withColumns({
    featureColumns: columnsOf([attachments]),
    features: [{ ...first, files: { [attachments.id]: files } }],
  });

const openFeature = (start: Plan, at = `/features?open=${first.id}`) =>
  openPage(
    at,
    start,
    {
      ...answers,
      [`PUT /api/features/${first.id}`]: saved(() => start),
      [`POST /api/files/${attachments.id}`]: () =>
        Response.json(photo, { status: 201 }),
      [`POST /api/undo/${changeSetId}`]: deleted,
    },
    ["plan:view", "features:view", "features:edit"],
  );

const undoSent = (fetch: Awaited<ReturnType<typeof openFeature>>["fetch"]) =>
  sentTo(fetch).filter((key) => key.startsWith("POST /api/undo/"));

describe("a Files column on Features", () => {
  it("names a feature's files in its cell, every one in its tip", async () => {
    await openFeature(withFiles([photo, survey]));
    const grid = screen.getByRole("grid", { name: "Features" });
    const names = within(grid).getByText("crane.png, site-survey.pdf");
    expect(names.getAttribute("data-tip")).toBe("crane.png\nsite-survey.pdf");
  });

  it("lists them in the feature's details, each with its menu", async () => {
    await openFeature(withFiles([survey]));
    const panel = sidePanel();
    expect(
      await within(panel).findByRole("button", { name: survey.name }),
    ).toBeDefined();
    expect(
      within(panel).getByRole("button", { name: `Actions for ${survey.name}` }),
    ).toBeDefined();
  });

  it("adds a file chosen in the details, saving it first, with Undo", async () => {
    const { fetch } = await openFeature(withFiles([survey]));
    await userEvent.upload(
      await within(sidePanel()).findByLabelText("Add files to Attachments"),
      new File(["png"], "crane.png"),
    );
    await waitFor(() => {
      expect(sent(fetch, `PUT /api/features/${first.id}`)).toEqual([
        expect.objectContaining({
          files: { [attachments.id]: [photo.id, survey.id] },
        }),
      ]);
    });
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(() => {
      expect(undoSent(fetch)).toEqual([`POST /api/undo/${changeSetId}`]);
    });
  });

  it("keeps an image's preview open, with focus in place, when Undo of its adding is refused", async () => {
    // Given a feature's image just added, with its preview open and focus on its title
    const start = withFiles([survey]);
    let refuseUndo: () => void = () => undefined;
    const { held } = await openPage(
      `/features?open=${first.id}`,
      start,
      {
        ...answers,
        [`POST /api/files/${attachments.id}`]: () =>
          Response.json(photo, { status: 201 }),
        [`PUT /api/features/${first.id}`]: () => {
          held.plan = withFiles([photo, survey]);
          return saved(() => held.plan)();
        },
        [`POST /api/undo/${changeSetId}`]: () =>
          new Promise<Response>((resolve) => {
            refuseUndo = () => {
              resolve(
                Response.json(
                  {
                    worded: true,
                    error: "Changes to the plan can't be undone yet",
                  },
                  { status: 409 },
                ),
              );
            };
          }),
      },
      ["plan:view", "features:view", "features:edit"],
    );
    await userEvent.upload(
      await within(sidePanel()).findByLabelText("Add files to Attachments"),
      new File(["png"], photo.name),
    );
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: photo.name }),
    );
    const preview = await screen.findByRole("region", { name: photo.name });
    const title = within(preview).getByRole("heading", { name: photo.name });
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });

    // When Undo is pressed, the details showing the feature without the image until the server
    // answers, and the server refuses it
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(() => {
      expect(
        within(sidePanel()).queryByRole("button", { name: photo.name }),
      ).toBeNull();
    });
    refuseUndo();
    expect(
      await screen.findByText("Changes to the plan can't be undone yet"),
    ).toBeDefined();

    // Then the preview stays open, with focus still on its title
    expect(screen.getByRole("region", { name: photo.name })).toBe(preview);
    expect(document.activeElement).toBe(title);
  });

  it("removes a file once asked, offering no Undo", async () => {
    const { fetch } = await openFeature(withFiles([photo, survey]));
    await userEvent.click(
      await within(sidePanel()).findByRole("button", {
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
    await waitFor(() => {
      expect(sent(fetch, `PUT /api/features/${first.id}`)).toEqual([
        expect.objectContaining({ files: { [attachments.id]: [photo.id] } }),
      ]);
    });
    await userEvent.keyboard("{Control>}z{/Control}");
    expect(undoSent(fetch)).toEqual([]);
  });

  it("names the browser's refusal of a file under its row", async () => {
    const { fetch } = await openFeature(withFiles([]));
    await userEvent.upload(
      await within(sidePanel()).findByLabelText("Add files to Attachments"),
      new File(["?"], "tool.exe"),
      { applyAccept: false },
    );
    expect(
      await within(sidePanel()).findByText(
        "Choose an image, PDF or document for Attachments, not tool.exe",
      ),
    ).toBeDefined();
    expect(sentTo(fetch)).not.toContain(`POST /api/files/${attachments.id}`);
  });

  it("sends a file added in New feature with the feature", async () => {
    const start = withFiles([]);
    const { fetch } = await openPage(
      "/features",
      start,
      {
        ...answers,
        "POST /api/features": addingAnswer(() => start),
        [`POST /api/files/${attachments.id}`]: () =>
          Response.json(photo, { status: 201 }),
      },
      ["plan:view", "features:view", "features:edit"],
    );
    await userEvent.click(await newButton("feature"));
    const form = await screen.findByRole("region", { name: "New feature" });
    await userEvent.type(
      within(form).getByRole("textbox", { name: /^Name/ }),
      "Fictional Filed",
    );
    await userEvent.upload(
      within(form).getByLabelText("Add files to Attachments"),
      new File(["png"], "crane.png"),
    );
    expect(await within(form).findByText(photo.name)).toBeDefined();
    expect(within(form).queryByRole("button", { name: photo.name })).toBeNull();
    await userEvent.click(within(form).getByRole("button", { name: "Add" }));
    await waitFor(() => {
      expect(sent(fetch, "POST /api/features")).toMatchObject([
        {
          records: [
            {
              name: "Fictional Filed",
              files: { [attachments.id]: [photo.id] },
            },
          ],
        },
      ]);
    });
  });
});

describe("a feature's Files cell", () => {
  const focusedCell = async () => {
    const opened = await openFeature(withFiles([survey]), "/features");
    await screen.findByRole("grid", { name: "Features" });
    const cell = recordCell(first.id, attachments.id) as HTMLElement;
    act(() => {
      cell.focus();
    });
    return { ...opened, cell };
  };

  it("opens the feature's details at Add files from F2", async () => {
    await focusedCell();
    await userEvent.keyboard("{F2}");
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(sidePanel()).getByRole("button", { name: "Add files" }),
      );
    });
  });

  it("puts focus back on the cell as the details it opened close", async () => {
    const { cell } = await focusedCell();
    await userEvent.keyboard("{F2}");
    await userEvent.click(
      await within(sidePanel()).findByRole("button", { name: /^Close / }),
    );
    await waitFor(() => {
      expect(document.activeElement).toBe(cell);
    });
  });

  it("saves a pasted screenshot", async () => {
    pinToday();
    const { fetch, cell } = await focusedCell();
    fireEvent.paste(cell, pasting([screenshot()]));
    await waitFor(() => {
      expect(sent(fetch, `PUT /api/features/${first.id}`)).toEqual([
        expect.objectContaining({
          files: { [attachments.id]: [photo.id, survey.id] },
        }),
      ]);
    });
  });
});
