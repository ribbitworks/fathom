// SPDX-License-Identifier: Apache-2.0

// Tests for the shared table's selected cell as a record's details close, with gadgets.

import { MantineProvider } from "@mantine/core";
import { act, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RecordGrid } from "./record-grid.tsx";
import type { RecordTable } from "./record-table.ts";
import type { RowGroup } from "./row-groups.ts";
import { emptyView, type View } from "./table-view.ts";
import { noop, testTheme } from "./test-support.tsx";
import {
  type Gadget,
  type GadgetChange,
  actions,
  gadget,
  gadgetTable,
} from "./test-gadgets.tsx";

// Draws the gadgets with one's details open, and gives a way to close them.
function renderOpen(
  gadgets: Gadget[],
  open: string,
  {
    table = gadgetTable(),
    view = emptyView,
  }: {
    table?: RecordTable<Gadget, GadgetChange, GadgetChange>;
    view?: View;
  } = {},
) {
  const grid = (selected: string | undefined) => (
    <MantineProvider theme={testTheme}>
      <RecordGrid
        records={gadgets}
        table={table}
        fields={[]}
        order={[]}
        lists={[]}
        canEdit={false}
        canEditColumns={false}
        view={view}
        onView={noop}
        actions={actions()}
        selected={selected}
      />
    </MantineProvider>
  );
  const { rerender } = render(grid(open));
  return {
    close: () => {
      rerender(grid(undefined));
    },
  };
}

// The cell a Tab into the table lands on, by its record and column.
const selectedCell = () =>
  document
    .querySelector('[role="gridcell"][tabindex="0"]')
    ?.getAttribute("data-record-cell");

const cellOf = (recordId: string, columnKey: string) => {
  const cell = document.querySelector<HTMLElement>(
    `[data-record-cell="${recordId} ${columnKey}"]`,
  );
  if (cell === null) throw new Error(`No cell ${recordId} ${columnKey}`);
  return cell;
};

// Selects a cell by focusing it, then leaves the table, as a click on the details would.
const selectThenLeave = (recordId: string, columnKey: string) => {
  act(() => {
    cellOf(recordId, columnKey).focus();
  });
  act(() => {
    (document.activeElement as HTMLElement).blur();
  });
};

const gadgets = [gadget("g1"), gadget("g2"), gadget("g3")];

describe("the selected cell as a record's details close", () => {
  it("moves to the record's row, in the first column while none was chosen", () => {
    const { close } = renderOpen(gadgets, "g3");

    close();

    expect(selectedCell()).toBe("g3 name");
  });

  it("keeps the column of the cell selected before", () => {
    const { close } = renderOpen(gadgets, "g3");
    selectThenLeave("g1", "code");

    close();

    expect(selectedCell()).toBe("g3 code");
  });

  it("stays where it was while the table no longer holds the record", () => {
    const { close } = renderOpen(gadgets, "gone");

    close();

    expect(selectedCell()).toBe("g1 name");
  });

  it("stays on a cell focused while the details were open", () => {
    const { close } = renderOpen(gadgets, "g3");
    act(() => {
      cellOf("g2", "name").focus();
    });

    close();

    expect(selectedCell()).toBe("g2 name");
  });

  it("stays on the record's row last used, where it has a row under each of several headings", () => {
    // Each letter of a gadget's code is a heading it's under.
    const byLetters: RecordTable<Gadget, GadgetChange, GadgetChange> = {
      ...gadgetTable(),
      groupings: [
        {
          key: "letters",
          label: "Letters",
          holds: "list",
          of: ({ code }) =>
            Array.from(code, (letter): RowGroup => ({
              key: letter,
              label: `Heading ${letter}`,
              rank: letter.charCodeAt(0),
            })) as [RowGroup, ...RowGroup[]],
        },
      ],
    };
    const { close } = renderOpen(
      [gadget("a", { code: "XY" }), gadget("b", { code: "X" })],
      "a",
      { table: byLetters, view: { ...emptyView, grouping: "letters" } },
    );
    const [, underY] = document.querySelectorAll<HTMLElement>(
      '[data-record-cell="a name"]',
    );
    act(() => {
      underY?.focus();
    });
    act(() => {
      underY?.blur();
    });

    close();

    expect(document.querySelector('[role="gridcell"][tabindex="0"]')).toBe(
      underY,
    );
  });
});
