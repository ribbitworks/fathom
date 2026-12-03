// SPDX-License-Identifier: Apache-2.0

// Tests that opening a record's details on the Projects page draws again only the rows it marks or
// unmarks, with the server's responses simulated.

import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openPage, plan, project } from "./test-projects-page.tsx";

// Semgrep can't parse typeof import() as a type argument.
type Grids = typeof import("./project-grids.tsx");

const { drawn } = vi.hoisted(() => ({ drawn: vi.fn() }));

// Projects' table, its Owner column counting each row it draws.
vi.mock("./project-grids.tsx", async (actual) => {
  const grids = await actual<Grids>();
  return {
    ...grids,
    projectTable: (...given: Parameters<Grids["projectTable"]>) => {
      const table = grids.projectTable(...given);
      return {
        ...table,
        columnsFor: (...shown: Parameters<typeof table.columnsFor>) =>
          table.columnsFor(...shown).map((column) =>
            column.key === "ownerId"
              ? {
                  ...column,
                  content: ({ id }: { id: string }) => {
                    drawn(id);
                    return id;
                  },
                }
              : column,
          ),
      };
    },
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const other = "11111111-0000-4000-8000-000000000002";
const third = "11111111-0000-4000-8000-000000000003";

describe("opening a project's details", () => {
  it("draws only the row it marks", async () => {
    await openPage(
      "/projects",
      plan({
        projects: [
          project(),
          project({ id: other, name: "Fictional Other", keyNumber: 2 }),
          project({ id: third, name: "Fictional Third", keyNumber: 3 }),
        ],
      }),
    );
    await act(async () => {
      await Promise.resolve();
    });
    drawn.mockClear();
    await userEvent.click(
      screen.getByRole("button", { name: "Show details of Fictional Other" }),
    );
    await waitFor(() => {
      expect(document.getElementById("project-record-panel")).not.toBeNull();
    });
    expect(new Set(drawn.mock.calls.map(([id]) => id as string))).toEqual(
      new Set([other]),
    );
  });
});
