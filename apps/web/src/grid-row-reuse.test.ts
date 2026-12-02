// SPDX-License-Identifier: Apache-2.0

// Tests for reusing the shared table's drawn rows: only while the edit or the open menu alone
// changes, drawing again the rows edited or whose menu opened or closed, and every row once anything
// else changes.

import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { useRowReuse } from "./grid-row-reuse.ts";

const rows = ["a", "b", "c"];
const always = () => true;
const props = { everyone: rows };

// Draws each row as a new element, counting how many were drawn.
function drawing() {
  const drawn: string[] = [];
  const draw = (row: string): ReactNode[] => {
    drawn.push(row);
    return [{ row }] as unknown as ReactNode[];
  };
  return { drawn, draw };
}

const noEdit = { problem: undefined, editingAt: undefined, menuFor: undefined };
const editIn = (row: string) => ({
  ...noEdit,
  editingAt: { row, column: "name" },
});
const menuOn = (key: string) => ({
  ...noEdit,
  menuFor: { key, place: "end" },
});

interface Drawing {
  state: object;
  editingRow: number | undefined;
  sources?: object;
  reusable?: (row: string) => boolean;
}

// The table's rows drawn once as first given, then again as each next one is, returning the rows
// drawn again each time.
function drawnAgain(first: Drawing, ...next: Drawing[]) {
  const { result, rerender } = renderHook(
    ({ given }: { given: object }) => useRowReuse(given).rowReuse,
    { initialProps: { given: first.state } },
  );
  result.current.draw(
    props,
    rows,
    String,
    always,
    first.editingRow,
    drawing().draw,
  );
  return next.map(
    ({ state, editingRow, sources = props, reusable = always }) => {
      rerender({ given: state });
      const again = drawing();
      result.current.draw(
        sources,
        rows,
        String,
        reusable,
        editingRow,
        again.draw,
      );
      return again.drawn;
    },
  );
}

describe("reusing the drawn rows", () => {
  it("draws again only the rows an edit is in as it starts, moves and ends", () => {
    // Given rows drawn with no edit open
    // When an edit starts in the second row, moves to the third and ends
    const [starting, moving, ending] = drawnAgain(
      { state: noEdit, editingRow: undefined },
      { state: editIn("b"), editingRow: 1 },
      { state: editIn("c"), editingRow: 2 },
      { state: noEdit, editingRow: undefined },
    );
    // Then each time only the rows edited, before and now, are drawn again
    expect(starting).toEqual(["b"]);
    expect(moving).toEqual(["b", "c"]);
    expect(ending).toEqual(["c"]);
  });

  it("always draws again a row it may not reuse, such as a new row", () => {
    // Given rows drawn with no edit open
    // When an edit starts in the first row, the third one not to be reused
    const [again] = drawnAgain(
      { state: noEdit, editingRow: undefined },
      { state: editIn("a"), editingRow: 0, reusable: (row) => row !== "c" },
    );
    // Then the third is drawn again with the first
    expect(again).toEqual(["a", "c"]);
  });

  it("draws every row again when drawn again with the same edit open", () => {
    // Given rows drawn with an edit open in the second row
    const inSecond = editIn("b");
    // When they are drawn again with that edit unchanged
    const [again] = drawnAgain(
      { state: inSecond, editingRow: 1 },
      { state: inSecond, editingRow: 1 },
    );
    // Then every row is drawn
    expect(again).toEqual(rows);
  });

  it("draws again only the row whose menu opens, then the one whose menu closes", () => {
    // Given rows drawn with no menu open
    // When the second row's menu opens, then closes
    const [opening, closing] = drawnAgain(
      { state: noEdit, editingRow: undefined },
      { state: menuOn("b"), editingRow: undefined },
      { state: noEdit, editingRow: undefined },
    );
    // Then each time only that row is drawn again
    expect(opening).toEqual(["b"]);
    expect(closing).toEqual(["b"]);
  });

  it("draws again only the rows of an edit and a menu changing together", () => {
    const [again] = drawnAgain(
      { state: menuOn("a"), editingRow: undefined },
      { state: editIn("c"), editingRow: 2 },
    );
    expect(again).toEqual(["a", "c"]);
  });

  it.each([
    ["the table is drawn again with nothing changed", noEdit, props],
    [
      "what the table was given changes with the edit",
      editIn("b"),
      { everyone: [...rows] },
    ],
    [
      "the table's state changes with the edit",
      { ...editIn("b"), problem: "Name needed" },
      props,
    ],
    [
      "the table's state changes as a menu opens",
      { ...menuOn("b"), problem: "Name needed" },
      props,
    ],
  ])("draws every row again when %s", (_change, state, sources) => {
    // Given rows drawn with no edit open
    // When they are drawn again with that change
    const [again] = drawnAgain(
      { state: noEdit, editingRow: undefined },
      { state, editingRow: undefined, sources },
    );
    // Then every row is drawn
    expect(again).toEqual(rows);
  });
});
