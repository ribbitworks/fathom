// SPDX-License-Identifier: Apache-2.0

// Tests that the shared table draws again only the rows an edit is in while the edit alone changes,
// and every row once the page draws it again.

import { MantineProvider } from "@mantine/core";
import { act, render } from "@testing-library/react";
import { StrictMode } from "react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RecordGrid } from "./record-grid.tsx";
import type { RecordTable } from "./record-table.ts";
import { emptyView } from "./table-view.ts";
import {
  actions,
  colour,
  colours,
  type Gadget,
  type GadgetChange,
  gadget,
  gadgetColumns,
  gadgetTable,
} from "./test-gadgets.tsx";
import { noop, testTheme } from "./test-support.tsx";

const rowCount = 20;
const gadgets = Array.from({ length: rowCount }, (_, index) =>
  gadget(`g${String(index)}`),
);

// A table whose Code column counts each row it draws, by the record it draws.
function countingTable() {
  const drawn = vi.fn((record: Gadget) => record.code);
  const table: RecordTable<Gadget, GadgetChange, GadgetChange> = {
    ...gadgetTable(),
    columnsFor: (fields, lists, order) =>
      gadgetColumns(fields, lists, order).map((column) =>
        column.key === "code" ? { ...column, content: drawn } : column,
      ),
  };
  const drawnIds = () => drawn.mock.calls.map(([record]) => record.id);
  return { drawn, drawnIds, table };
}

const tableOf = (
  records: Gadget[],
  table: RecordTable<Gadget, GadgetChange, GadgetChange>,
  given: ReturnType<typeof actions>,
) => (
  // Drawn as the app draws, each change made twice in development.
  <StrictMode>
    <MantineProvider theme={testTheme}>
      <RecordGrid
        records={records}
        table={table}
        fields={[colour]}
        order={[]}
        lists={[colours]}
        canEdit
        approves={[]}
        canEditColumns={false}
        view={emptyView}
        onView={noop}
        actions={given}
      />
    </MantineProvider>
  </StrictMode>
);

const focusCell = (id: string) => {
  act(() => {
    document.getElementById(id)?.focus();
  });
};

describe("drawing the shared table again", () => {
  it("draws again only the row an edit is in as it starts and is saved", async () => {
    // Given a long table, drawn once, with a cell chosen
    const { drawn, drawnIds, table } = countingTable();
    render(tableOf(gadgets, table, actions()));
    focusCell("cell-g3-name");
    drawn.mockClear();

    // When a name is typed into the cell and saved, the page not yet drawing it again
    await userEvent.keyboard("Gizmo{Enter}");

    // Then only that row is drawn again
    expect(new Set(drawnIds())).toEqual(new Set(["g3"]));
  });

  it("draws every row again when the page draws the table again", () => {
    // Given a long table, drawn once
    const { drawn, drawnIds, table } = countingTable();
    const given = actions();
    const { rerender } = render(tableOf(gadgets, table, given));
    drawn.mockClear();

    // When the page draws it again with one record changed, as a saved change brings it back
    const changed = { ...gadgets[3], code: "CHANGED" } as Gadget;
    rerender(
      tableOf(
        gadgets.map((record, index) => (index === 3 ? changed : record)),
        { ...table },
        given,
      ),
    );

    // Then every row is drawn again, since any cell may read what the page changed
    expect(new Set(drawnIds()).size).toBe(rowCount);
  });
});
