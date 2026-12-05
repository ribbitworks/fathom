// SPDX-License-Identifier: Apache-2.0

// Tests for who sets an activity's Feature team on the Activities page: those who edit feature
// teams, in its cell, its details and New activity, and nobody else.

import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { recordCell } from "./test-support.tsx";
import {
  activity,
  answers,
  featureEditor,
  openPage,
  plan,
  sidePanel,
  withRelease,
} from "./test-projects-page.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const teamEditor = [...featureEditor, "people:view", "feature-teams:edit"];
const shown = activity();
const who = [
  ["those who edit feature teams", teamEditor, true],
  [
    "those who edit activities but not feature teams",
    [...featureEditor, "people:view"],
    false,
  ],
] as const;
const openAs = (permissions: readonly string[], path = "/activities") =>
  openPage(
    path,
    plan({ activities: [shown], canEditFeatures: true }),
    {
      ...answers,
      ...withRelease,
      // Seeing people reads the lists too.
      "GET /api/lists": () => Response.json({ lists: [] }),
    },
    [...permissions],
  );

describe("an activity's Feature team", () => {
  it.each(who)(
    "is changed in the table only by those who edit feature teams: %s",
    async (_who, permissions, edits) => {
      await openAs(permissions);
      const cell = recordCell(shown.id, "featureTeamId");

      expect(cell).not.toBeNull();
      expect(cell?.getAttribute("aria-readonly") === "true").toBe(!edits);
    },
  );

  it.each(who)(
    "has a pencil in an activity's details only for those who edit feature teams: %s",
    async (_who, permissions, edits) => {
      await openAs(permissions, `/activities?open=${shown.id}`);
      await screen.findByRole("heading", { name: shown.name });

      expect(within(sidePanel()).getByText("Feature team")).toBeTruthy();
      expect(
        within(sidePanel()).queryByRole("button", {
          name: "Change Feature team",
        }) !== null,
      ).toBe(edits);
    },
  );

  it.each(who)(
    "is offered in New activity only to those who edit feature teams: %s",
    async (_who, permissions, edits) => {
      await openAs(permissions);
      await userEvent.click(
        await screen.findByRole("button", { name: "New activity" }),
      );
      await screen.findByRole("heading", { name: "New activity" });

      expect(within(sidePanel()).queryByText("Feature team") !== null).toBe(
        edits,
      );
    },
  );
});
