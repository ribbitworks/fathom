// SPDX-License-Identifier: Apache-2.0

// Counts the records whose rows a page's table draws again, for tests that a change to one record's
// row draws no other.

import { act, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect, onTestFailed } from "vitest";
import type { RowReuse } from "./grid-row-reuse.ts";
import type { useGridState } from "./grid-selection.ts";

type GridRow = typeof import("./grid-row.tsx");
type GridState = ReturnType<typeof useGridState>;

type StateInput = {
  [Key in keyof GridState]: GridState[Key] extends (
    ...given: never[]
  ) => unknown
    ? never
    : Key;
}[keyof GridState];

// The table's own state that decides whether its rows are reused, as useRowReuse reads it.
const stateInputs = {
  newRows: true,
  latestNewRows: true,
  nextKey: true,
  activeAt: true,
  editingAt: true,
  panelOpen: true,
  panelWriting: true,
  noteChanged: true,
  typed: true,
  openedWith: true,
  problem: true,
  menuFor: true,
  pointMenu: true,
  dragging: true,
  filtering: true,
} satisfies Record<StateInput, true>;

const drawn = new Set<string>();
// Every row drawn since the test file began, so a page that has stopped drawing can be told.
let drawings = 0;

type Inputs = ReadonlyMap<string, unknown>;

interface Changes {
  inputs: string[];
  // Kept apart, as the table's reuse of its rows takes no notice of them.
  handlers: string[];
}

interface Drawing {
  // Undefined for a table's first drawing.
  changes: Changes | undefined;
  ids: string[];
  everyRow: boolean;
}

// Each drawing during a count, for a test that fails to say why its rows were drawn.
let counted: Drawing[] | undefined;
// By each table's onShown, which stays the same from one drawing to the next.
const lastInputs = new WeakMap<RowReuse["onShown"], Inputs>();

export const changesOf = (before: Inputs, now: Inputs): Changes => {
  const names = [...new Set([...before.keys(), ...now.keys()])].filter(
    (name) => !Object.is(before.get(name), now.get(name)),
  );
  const isHandler = (name: string) =>
    [before.get(name), now.get(name)].some(
      (value) => typeof value === "function",
    );
  return {
    inputs: names.filter((name) => !isHandler(name)),
    handlers: names.filter(isHandler),
  };
};

const reason = ({ inputs, handlers }: Changes): string => {
  const changed =
    inputs.length === 0 ? "no input changed" : `changed ${inputs.join(", ")}`;
  const given =
    handlers.length === 0 ? "" : `; new handlers ${handlers.join(", ")}`;
  return `${changed}${given}`;
};

export const explained = ({ changes, ids, everyRow }: Drawing): string => {
  const records = ids.length === 0 ? "no record" : ids.join(", ");
  const rows = everyRow ? `every row (${records})` : records;
  const why = changes === undefined ? "its first drawing" : reason(changes);
  return `- Drew ${rows}: ${why}`;
};

const explanation = (during: readonly Drawing[]): string =>
  [
    "Each drawing of a table during the count, and what changed since the last one made:",
    ...(during.length === 0 ? ["- Never"] : during.map(explained)),
  ].join("\n");

// A new row has no record, so isn't counted: the table draws it every time.
const counting = (
  reuse: RowReuse,
  grid: Pick<GridState, "menuFor">,
): RowReuse => ({
  ...reuse,
  draw: (sources, rows, keyOf, reusable, editingRow, drawRow, drawing) => {
    const inputs: Inputs = new Map([
      ...Object.entries(sources).map(([name, value]): [string, unknown] => [
        `sources.${name}`,
        value,
      ]),
      ...Object.entries(grid).filter(([name]) => name in stateInputs),
      // An open menu counts by its row alone.
      ["menuFor", grid.menuFor?.key],
      ["rows in view", drawing?.items?.join(" ")],
    ]);
    const before = lastInputs.get(reuse.onShown);
    lastInputs.set(reuse.onShown, inputs);
    const ids: string[] = [];
    let rowsDrawn = 0;
    const lines = reuse.draw(
      sources,
      rows,
      keyOf,
      reusable,
      editingRow,
      (row, rowIndex) => {
        const id = drawing?.idOf?.(row);
        if (id !== undefined) {
          drawn.add(id);
          ids.push(id);
        }
        drawings += 1;
        rowsDrawn += 1;
        return drawRow(row, rowIndex);
      },
      drawing,
    );
    counted?.push({
      changes: before && changesOf(before, inputs),
      ids,
      everyRow: rowsDrawn === lines.length,
    });
    return lines;
  },
});

// What each test file puts in place of grid-row.tsx, in a mock of its own, as only those come before
// its imports. So nothing here may import the app.
export const countingRows = (module: GridRow): GridRow => ({
  ...module,
  gridRows: (grid, noneShown) =>
    module.gridRows(
      { ...grid, rowReuse: counting(grid.rowReuse, grid) },
      noneShown,
    ),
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
// finished drawing what it opened with. A test that then fails prints why each was drawn.
export async function recordsRedrawn(
  happens: () => Promise<unknown>,
): Promise<string[]> {
  await drawingDone();
  if (drawings === 0)
    throw new Error("No row was counted: replace grid-row.tsx by countingRows");
  drawn.clear();
  const during: Drawing[] = [];
  counted = during;
  onTestFailed(() => {
    console.error(explanation(during));
  });
  try {
    await happens();
    await drawingDone();
  } finally {
    counted = undefined;
  }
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
