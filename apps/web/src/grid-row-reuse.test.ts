// SPDX-License-Identifier: Apache-2.0

// Tests for reusing the shared table's drawn rows: only while the edit or the open menu alone
// changes, drawing again the rows edited or whose menu opened or closed, and every row once anything
// else changes.

import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { type RowReuse, useRowReuse } from "./grid-row-reuse.ts";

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

// The table's row reuse, as a table given this state of its edit and menu holds it, with a drawing
// put on screen.
function rowsDrawn(state: object = noEdit) {
  const { result, rerender } = renderHook(
    ({ given }: { given: object }) => useRowReuse(given).rowReuse,
    { initialProps: { given: state } },
  );
  const draw: RowReuse["draw"] = (...given) => {
    const lines = result.current.draw(...given);
    result.current.onShown(lines);
    return lines;
  };
  return { result, rerender, draw };
}

interface Drawing {
  state: object;
  editingRow: number | undefined;
  sources?: object;
  reusable?: (row: string) => boolean;
}

// The table's rows drawn once as first given, then again as each next one is, returning the rows
// drawn again each time.
function drawnAgain(first: Drawing, ...next: Drawing[]) {
  const { draw, rerender } = rowsDrawn(first.state);
  // Each row stands for the record of its own name.
  draw(
    first.sources ?? props,
    rows,
    String,
    always,
    first.editingRow,
    drawing().draw,
    { idOf: String },
  );
  return next.map(
    ({ state, editingRow, sources = props, reusable = always }) => {
      rerender({ given: state });
      const again = drawing();
      draw(sources, rows, String, reusable, editingRow, again.draw, {
        idOf: String,
      });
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

  it("draws again only the rows of the record selected and the one before as the selection moves", () => {
    // Given rows drawn with none selected
    // When b is selected, then c, then none
    const [selecting, moving, clearing] = drawnAgain(
      { state: noEdit, editingRow: undefined },
      {
        state: noEdit,
        editingRow: undefined,
        sources: { ...props, selected: "b" },
      },
      {
        state: noEdit,
        editingRow: undefined,
        sources: { ...props, selected: "c" },
      },
      { state: noEdit, editingRow: undefined },
    );
    // Then each time only the rows it marks or unmarks are drawn again, as the details close too
    expect(selecting).toEqual(["b"]);
    expect(moving).toEqual(["b", "c"]);
    expect(clearing).toEqual(["c"]);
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

  it("draws only the rows given, keeping those left out for scrolling back to them", () => {
    // Given the first two rows drawn, as those in view
    const { draw, rerender } = rowsDrawn();
    const first = drawing();
    const before = draw(props, rows, String, always, undefined, first.draw, {
      items: [0, 1],
    });
    expect(first.drawn).toEqual(["a", "b"]);
    // When the table scrolls to the third alone
    rerender({ given: noEdit });
    const scrolled = drawing();
    const third = draw(props, rows, String, always, undefined, scrolled.draw, {
      items: [2],
    });
    // Then only it is drawn
    expect(scrolled.drawn).toEqual(["c"]);
    expect(third).toHaveLength(1);
    // And scrolling back draws none, giving the first two as drawn before
    rerender({ given: noEdit });
    const back = drawing();
    const after = draw(props, rows, String, always, undefined, back.draw, {
      items: [0, 1],
    });
    expect(back.drawn).toEqual([]);
    expect(after[0]).toBe(before[0]);
    expect(after[1]).toBe(before[1]);
  });

  it("draws every row in view again when the page draws the table again", () => {
    // Given the first two rows drawn, as those in view
    const { draw, rerender } = rowsDrawn();
    draw(props, rows, String, always, undefined, drawing().draw, {
      items: [0, 1],
    });
    // When the page draws the table again, with the same rows in view
    rerender({ given: noEdit });
    const again = drawing();
    draw(props, rows, String, always, undefined, again.draw, {
      items: [0, 1],
    });
    // Then both are drawn again, as with every row drawn
    expect(again.drawn).toEqual(["a", "b"]);
  });

  it("draws again a row whose menu closed while it was left out, once scrolled back to", () => {
    // Given every row drawn while the third row's menu is open
    const { draw, rerender } = rowsDrawn(menuOn("c"));
    draw(props, rows, String, always, undefined, drawing().draw);
    // When its menu closes while only the first row is drawn
    rerender({ given: noEdit });
    draw(props, rows, String, always, undefined, drawing().draw, {
      items: [0],
    });
    // Then scrolling back to it draws it again, but not the second
    rerender({ given: noEdit });
    const back = drawing();
    draw(props, rows, String, always, undefined, back.draw, {
      items: [1, 2],
    });
    expect(back.drawn).toEqual(["c"]);
  });

  it("draws again the rows whose row index heard changes", () => {
    // Given every row drawn with its row index
    const { draw, rerender } = rowsDrawn();
    draw(props, rows, String, always, undefined, drawing().draw, {
      ariaStarts: [2, 3, 4],
      items: [0, 1, 2],
    });
    // When the table scrolls to the first two, a heading now before the second
    rerender({ given: noEdit });
    const again = drawing();
    draw(props, rows, String, always, undefined, again.draw, {
      ariaStarts: [2, 4, 5],
      items: [0, 1],
    });
    // Then the second is drawn again, not the first
    expect(again.drawn).toEqual(["b"]);
  });

  it("reuses the rows of the drawing on screen, not of one made after it", () => {
    // Given the rows drawn twice, the first put on screen
    const { result, rerender } = rowsDrawn();
    const draw = (editingRow?: number) =>
      result.current.draw(
        props,
        rows,
        String,
        always,
        editingRow,
        drawing().draw,
      );
    const shown = draw();
    draw();
    result.current.onShown(shown);
    // When an edit starts in the second row
    rerender({ given: editIn("b") });
    const again = draw(1);
    // Then the others are those on screen
    expect(again[0]).toBe(shown[0]);
    expect(again[2]).toBe(shown[2]);
  });
});
