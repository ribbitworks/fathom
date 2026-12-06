// SPDX-License-Identifier: Apache-2.0

// Tests for New column on a table holding as many added columns as it may, with the server's
// responses simulated: turned off, saying why, on People, Features and Schedules, and no line where
// New column isn't offered.

import {
  type ColumnTable,
  mostAddedColumns,
  tooManyAddedColumns,
} from "@fathom/shared";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  columnsOf,
  openWith,
  size,
  withColumns,
} from "./test-feature-columns.tsx";
import { editor, openPeople, site, viewer } from "./test-people-page.tsx";
import { setUpEachTest, streamsGrid } from "./test-releases-page.tsx";
import { fictionalStream, streamsAnswer } from "./test-releases.ts";
import {
  fictionalUser,
  noPlanColumns,
  numberColumnDraft,
  renderApp,
  serverAnswers,
} from "./test-support.tsx";

setUpEachTest();

// As many columns as a table may hold, each copied from the one given with an id and name of its own.
const asMany = <Column extends { id: string; name: string }>(column: Column) =>
  Array.from({ length: mostAddedColumns }, (_, index) => ({
    ...column,
    id: `${column.id}-${String(index)}`,
    name: `${column.name} ${String(index + 1)}`,
  }));

// New column, turned off, described by the line saying why.
function expectTurnedOff(table: ColumnTable) {
  const newColumn = screen.getByRole("button", { name: "New column" });
  expect(newColumn).toHaveProperty("disabled", true);
  expect(newColumn.getAttribute("aria-describedby")).toBe(
    screen.getByText(tooManyAddedColumns(table)).id,
  );
}

describe("New column on a full table", () => {
  it("is turned off on People, saying why", async () => {
    const fields = asMany(site);
    await openPeople({
      "GET /api/people": () =>
        Response.json({
          people: [],
          fields,
          order: fields.map(({ id }) => id),
        }),
    });
    expectTurnedOff("people");
  });

  it("is turned off on Features, saying why", async () => {
    await openWith(withColumns({ featureColumns: columnsOf(asMany(size)) }));
    await screen.findByText(tooManyAddedColumns("features"));
    expectTurnedOff("features");
  });

  it("is turned off on Schedules, saying why", async () => {
    const fields = asMany(numberColumnDraft("schedules", "f8", "Budget"));
    serverAnswers({
      "GET /api/session": () =>
        Response.json({
          ...fictionalUser,
          permissions: [
            "configuration:view",
            "configuration:edit",
            "people:view",
          ],
        }),
      "GET /api/lists": () => Response.json({ lists: [] }),
      "GET /api/release-streams": streamsAnswer([fictionalStream()], {
        scheduleColumns: {
          ...noPlanColumns,
          fields,
          order: fields.map(({ id }) => id),
        },
      }),
    });
    renderApp("/releases?tab=schedules");
    await streamsGrid();
    expectTurnedOff("schedules");
  });
});

describe("a full table where New column isn't offered", () => {
  const full = asMany(site);
  const fullPeople = () =>
    Response.json({
      people: [],
      fields: full,
      order: full.map(({ id }) => id),
    });

  it("shows no line on People for a role that can't change columns", async () => {
    await openPeople({
      "GET /api/people": fullPeople,
      "GET /api/session": viewer,
    });
    expect(screen.queryByRole("button", { name: "New column" })).toBeNull();
    expect(screen.queryByText(tooManyAddedColumns("people"))).toBeNull();
  });

  it("shows no line on People on another day", async () => {
    const onDay = "2025-03-01";
    serverAnswers({
      "GET /api/session": editor,
      "GET /api/people": fullPeople,
      [`GET /api/people?on=${onDay}`]: fullPeople,
      "GET /api/lists": () => Response.json({ lists: [] }),
    });
    renderApp(`/people?day=${onDay}`);
    await screen.findByRole("grid", { name: "People" });
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "New column" })).toBeNull();
    });
    expect(screen.queryByText(tooManyAddedColumns("people"))).toBeNull();
  });

  it("shows no line on Features for a role that can't edit features", async () => {
    await openWith(
      withColumns({ featureColumns: columnsOf(asMany(size)) }),
      {},
      ["plan:view", "features:view", "people:view"],
    );
    await screen.findByRole("grid", { name: "Features" });
    expect(screen.queryByRole("button", { name: "New column" })).toBeNull();
    expect(screen.queryByText(tooManyAddedColumns("features"))).toBeNull();
  });
});
