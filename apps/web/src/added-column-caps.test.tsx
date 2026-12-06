// SPDX-License-Identifier: Apache-2.0

// Tests for New column on a table holding as many added columns as it may, with the server's
// responses simulated: turned off, with the line above the table saying why, on People, Features
// and Schedules.

import {
  type ColumnTable,
  mostAddedColumns,
  tooManyAddedColumns,
} from "@fathom/shared";
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  columnsOf,
  openWith,
  size,
  withColumns,
} from "./test-feature-columns.tsx";
import { openPeople, site } from "./test-people-page.tsx";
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
