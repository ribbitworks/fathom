// SPDX-License-Identifier: Apache-2.0

// Tests that the shared table draws again only the rows an edit is in while the edit alone changes,
// every row once the page draws it again with anything changed, and none as it opens a panel beside it
// or the page above it is drawn again.

import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PublishDraftProvider } from "./publish-draft.tsx";
import { RecordGrid } from "./record-grid.tsx";
import type { SidePanel } from "./side-panel.tsx";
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

// Kept from one drawing to the next, as a page keeps what it gives the table.
const fields = [colour];
const lists = [colours];
const noOrder: string[] = [];
const noApprovals: [] = [];

const tableOf = (
  records: Gadget[],
  table: RecordTable<Gadget, GadgetChange, GadgetChange>,
  given: ReturnType<typeof actions>,
  panels: readonly SidePanel[] = [],
  // Given as a page drawing again gives them: new, but alike.
  alike = false,
) => (
  // Drawn as the app draws, each change made twice in development.
  <StrictMode>
    <MantineProvider theme={testTheme}>
      <RecordGrid
        records={records}
        table={table}
        fields={fields}
        order={alike ? [] : noOrder}
        lists={lists}
        canEdit
        approves={alike ? [] : noApprovals}
        canEditColumns={false}
        view={alike ? { ...emptyView } : emptyView}
        onView={noop}
        actions={given}
        panels={panels}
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

  it("draws no row again when the page opens a panel beside the table, giving it the same else", () => {
    // Given a long table, drawn once
    const { drawn, drawnIds, table } = countingTable();
    const given = actions();
    const { rerender } = render(tableOf(gadgets, table, given));
    expect(drawn).toHaveBeenCalled();
    drawn.mockClear();

    // When the page opens a panel beside it
    rerender(
      tableOf(gadgets, table, given, [
        {
          key: "details",
          id: "gadget-details",
          name: "details",
          node: <p>Gadget details</p>,
        },
      ]),
    );

    // Then the panel shows, and no row is drawn again
    expect(screen.getByText("Gadget details")).toBeTruthy();
    expect(drawnIds()).toEqual([]);
  });

  it("closes the record's details as the page now asks, from a row it didn't draw again", async () => {
    // Given a record's details open, its row drawn once
    const { drawnIds, drawn, table } = countingTable();
    const opening = { ...table, showDetails: noop };
    const given = actions();
    const shown = (close: (id: string) => void) => (
      <MantineProvider theme={testTheme}>
        <RecordGrid
          records={gadgets}
          table={opening}
          fields={fields}
          order={noOrder}
          lists={lists}
          canEdit
          approves={noApprovals}
          canEditColumns={false}
          view={emptyView}
          onView={noop}
          actions={given}
          selected="g1"
          closeSelected={close}
        />
      </MantineProvider>
    );
    const before = vi.fn();
    const now = vi.fn();
    const { rerender } = render(shown(before));
    drawn.mockClear();

    // When the page gives another way to close them, such as one that asks first, and they're closed
    rerender(shown(now));
    expect(drawnIds()).toEqual([]);
    await userEvent.click(
      screen.getByRole("button", { name: "Show details of Gadget g1" }),
    );

    // Then that's the way they close
    expect(now).toHaveBeenCalledWith("g1");
    expect(before).not.toHaveBeenCalled();
  });

  it("draws no row again when a page offering Publish draft is drawn again", () => {
    // Given a long table under the offer to publish drafts, drawn once
    const { drawn, drawnIds, table } = countingTable();
    const kept = tableOf(gadgets, table, actions());
    const client = new QueryClient();
    const publishing = () => (
      <QueryClientProvider client={client}>
        <MantineProvider theme={testTheme}>
          <PublishDraftProvider publishes>{kept}</PublishDraftProvider>
        </MantineProvider>
      </QueryClientProvider>
    );
    const { rerender } = render(publishing());
    expect(drawn).toHaveBeenCalled();
    drawn.mockClear();

    // When the page above it is drawn again, as a change of address does
    rerender(publishing());

    // Then no row is drawn again
    expect(drawnIds()).toEqual([]);
  });

  it("draws no row again when the page gives new but alike actions, view and empty lists", () => {
    // Given a long table, drawn once
    const { drawn, drawnIds, table } = countingTable();
    const { rerender } = render(tableOf(gadgets, table, actions()));
    expect(drawn).toHaveBeenCalled();
    drawn.mockClear();

    // When the page draws it again, making each of them anew
    rerender(tableOf(gadgets, table, actions(), [], true));

    // Then no row is drawn again
    expect(drawnIds()).toEqual([]);
  });

  it("has a row kept from before call the page's latest handler", async () => {
    // Given a long table, drawn again with a new handler for saving a change
    const { drawn, table } = countingTable();
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = render(
      tableOf(gadgets, table, actions({ update: first })),
    );
    rerender(tableOf(gadgets, table, actions({ update: latest }), [], true));
    drawn.mockClear();

    // When a name is typed into a row kept from before, and saved
    focusCell("cell-g3-name");
    await userEvent.keyboard("Gizmo{Enter}");

    // Then the latest handler saves it
    expect(latest).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
  });
});
