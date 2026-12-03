// SPDX-License-Identifier: Apache-2.0

// Counts the records whose rows a page's table draws again, for tests that a change to one record's
// row draws no other.

import { act, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect } from "vitest";
import type { RowReuse } from "./grid-row-reuse.ts";

type GridRow = typeof import("./grid-row.tsx");

const drawn = new Set<string>();
// Every row drawn since the test file began, so a page that has stopped drawing can be told.
let drawings = 0;

// A new row has no record, so isn't counted: the table draws it every time.
const counting = (reuse: RowReuse): RowReuse => ({
  ...reuse,
  draw: (sources, rows, keyOf, reusable, editingRow, drawRow, drawing) =>
    reuse.draw(
      sources,
      rows,
      keyOf,
      reusable,
      editingRow,
      (row, rowIndex) => {
        const id = drawing?.idOf?.(row);
        if (id !== undefined) drawn.add(id);
        drawings += 1;
        return drawRow(row, rowIndex);
      },
      drawing,
    ),
});

// What each test file puts in place of grid-row.tsx, in a mock of its own, as only those come before
// its imports. So nothing here may import the app.
export const countingRows = (module: GridRow): GridRow => ({
  ...module,
  gridRows: (grid, noneShown) =>
    module.gridRows({ ...grid, rowReuse: counting(grid.rowReuse) }, noneShown),
});

const quietFrames = 3;
const mostFrames = 200;

// Waits until the page's table has drawn no row for a few frames, as reads, focus and Mantine's own
// changes each come a frame or so after what caused them.
async function drawingDone() {
  let quiet = 0;
  for (let frame = 0; frame < mostFrames; frame += 1) {
    const before = drawings;
    await act(async () => {
      await new Promise((resolve) => {
        requestAnimationFrame(resolve);
      });
    });
    quiet = drawings === before ? quiet + 1 : 0;
    if (quiet === quietFrames) return;
  }
  throw new Error("The page's table never stopped drawing its rows");
}

// The records, by identifier, whose rows are drawn again by something that happens, once the page has
// finished drawing what it opened with.
export async function recordsRedrawn(
  happens: () => Promise<unknown>,
): Promise<string[]> {
  await drawingDone();
  if (drawings === 0)
    throw new Error("No row was counted: replace grid-row.tsx by countingRows");
  drawn.clear();
  await happens();
  await drawingDone();
  return [...drawn];
}

// Types in a cell, then leaves it as it was, since a value saved changes the page's records, and so
// draws every row.
export async function typeThenCancel(cell: HTMLElement | undefined) {
  if (cell === undefined) throw new Error("No cell to type in");
  act(() => {
    cell.focus();
  });
  await userEvent.keyboard("x");
  const editor = await within(cell).findByRole("textbox");
  await waitFor(() => {
    expect(document.activeElement).toBe(editor);
  });
  await userEvent.keyboard("{Escape}");
  await waitFor(() => {
    expect(editor.isConnected).toBe(false);
  });
}
