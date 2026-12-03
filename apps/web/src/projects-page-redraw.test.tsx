// SPDX-License-Identifier: Apache-2.0

// Tests that opening a record's details on the Projects page draws again only the rows it marks or
// unmarks, with the server's responses simulated.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { recordsRedrawn } from "./test-redrawn-rows.ts";
import { openPage, plan, project } from "./test-projects-page.tsx";

vi.mock("./grid-row.tsx", async (actual) =>
  (await import("./test-redrawn-rows.ts")).countingRows(await actual()),
);

afterEach(() => {
  vi.unstubAllGlobals();
});

const other = "11111111-0000-4000-8000-000000000002";

describe("opening a project's details", () => {
  it("draws only the row it marks", async () => {
    await openPage(
      "/projects",
      plan({
        projects: [
          project(),
          project({ id: other, name: "Fictional Other", keyNumber: 2 }),
        ],
      }),
    );
    const drawn = await recordsRedrawn(async () => {
      await userEvent.click(
        screen.getByRole("button", { name: "Show details of Fictional Other" }),
      );
      await waitFor(() => {
        expect(document.getElementById("project-record-panel")).not.toBeNull();
      });
    });
    expect(drawn).toEqual([other]);
  });
});
