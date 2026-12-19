// SPDX-License-Identifier: Apache-2.0

// Tests for a person's files in their details beside the Org chart, which wait on the chart's own
// changes as People's do: a preview stays open through an Undo the server refuses.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { s1 } from "./test-people-page.tsx";
import {
  columnEditor,
  peopleHolding,
  personWith,
} from "./test-people-columns.tsx";
import { chartAnswer, setUpEachTest } from "./test-org-chart-page.tsx";
import { positions, renderApp, serverAnswers } from "./test-support.tsx";

setUpEachTest();

const documents = {
  id: "f1",
  keyNumber: 1,
  name: "Documents",
  type: "files",
  listId: null,
  visibility: "general",
  multiple: true,
  required: false,
};
const photo = {
  id: "7c1e9d24-5a3b-4e8f-b2d6-91f0a4c3e5b7",
  name: "crane.png",
  type: "png",
  size: 4,
};

describe("a person's files beside the Org chart", () => {
  it("keep an image's preview open, with focus in place, when Undo of its adding is refused", async () => {
    // Given Uma's image just added, its preview open with focus on its title, and Undo answered
    // only when the test says
    let held: object[] = [];
    let refuseUndo: () => void = () => undefined;
    serverAnswers({
      "GET /api/session": columnEditor,
      "GET /api/org-chart": chartAnswer,
      "GET /api/people": () =>
        peopleHolding(
          [
            {
              ...personWith("p4", "Uma Fictional", "files", { f1: held }),
              employeeId: "FX-p4",
            },
          ],
          [documents],
        )(),
      "GET /api/lists": () => Response.json({ lists: [positions] }),
      "POST /api/files/f1": () => Response.json(photo, { status: 201 }),
      "PATCH /api/people/p4": () => {
        held = [photo];
        return Response.json({ changeSetId: s1 });
      },
      [`POST /api/undo/${s1}`]: () =>
        new Promise<Response>((resolve) => {
          refuseUndo = () => {
            resolve(
              Response.json(
                { worded: true, error: "This change can't be undone" },
                { status: 409 },
              ),
            );
          };
        }),
    });
    renderApp("/org-chart?open=FX-p4");
    const details = () =>
      screen.findByRole("region", { name: "Uma Fictional" });
    await userEvent.upload(
      await within(await details()).findByLabelText("Add files to Documents"),
      new File(["png"], photo.name, { type: "image/png" }),
    );
    await userEvent.click(
      await within(await details()).findByRole("button", { name: photo.name }),
    );
    const preview = await screen.findByRole("region", { name: photo.name });
    const title = within(preview).getByRole("heading", { name: photo.name });
    await waitFor(() => {
      expect(document.activeElement).toBe(title);
    });

    // When Undo is pressed, the details showing Uma without the image until the server answers,
    // and the server refuses it
    await userEvent.keyboard("{Control>}z{/Control}");
    await waitFor(async () => {
      expect(
        within(await details()).queryByRole("button", { name: photo.name }),
      ).toBeNull();
    });
    refuseUndo();
    expect(
      await screen.findByText("This change can't be undone"),
    ).toBeDefined();

    // Then the preview stays open, with focus still on its title
    expect(screen.getByRole("region", { name: photo.name })).toBe(preview);
    expect(document.activeElement).toBe(title);
  });
});
