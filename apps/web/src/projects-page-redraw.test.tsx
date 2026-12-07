// SPDX-License-Identifier: Apache-2.0

// Tests that opening a record's details on the Projects page, or a panel beside them on Features,
// draws again only the rows it marks or unmarks, with the server's responses simulated.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { recordsRedrawn } from "./test-redrawn-rows.ts";
import {
  answers,
  featureEditor,
  featurePlan,
  later,
  openPage,
  plan,
  project,
  second,
} from "./test-projects-page.tsx";
import { discussionPanel, openButton, page } from "./test-discussions.tsx";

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

describe("opening a feature's discussion", () => {
  it("draws no row again", async () => {
    await openPage(
      `/features?open=${later.id}`,
      featurePlan({ features: [later, second] }),
      {
        ...answers,
        "GET /api/discussions/counts/feature": () =>
          Response.json({ counts: [] }),
        [`GET /api/discussions/feature/${later.id}`]: () =>
          Response.json(page([])),
      },
      featureEditor,
    );
    await screen.findByRole("button", { name: "Open Discussion" });
    const drawn = await recordsRedrawn(async () => {
      await userEvent.click(openButton());
      await discussionPanel();
    });
    expect(drawn).toEqual([]);
  });
});
