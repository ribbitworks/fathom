// SPDX-License-Identifier: Apache-2.0

// Tests for reusing the shared table's drawn rows while an edit only starts or a row's menu only
// opens or closes: which rows are drawn again, and that any other change draws them all.

import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { useRowReuse } from "./grid-row-reuse.ts";

const rows = ["a", "b", "c"];
const always = () => true;

// Draws each row as a new element, counting how many were drawn.
function drawing() {
  const drawn: string[] = [];
  const draw = (row: string): ReactNode[] => {
    drawn.push(row);
    return [{ row }] as unknown as ReactNode[];
  };
  return { drawn, draw };
}

function rowsDrawn(state: object = { problem: undefined }) {
  const { result, rerender } = renderHook(
    ({ given }: { given: object }) => useRowReuse(given).rowReuse,
    { initialProps: { given: state } },
  );
  return { result, rerender };
}

describe("reusing the drawn rows", () => {
  it("draws again only the rows the edit starting and the one before it are in", () => {
    // Given rows drawn once
    const { result } = rowsDrawn();
    const props = { records: rows };
    const first = drawing();
    const before = result.current.draw(
      props,
      rows,
      String,
      always,
      undefined,
      first.draw,
    );
    // When an edit starts in the second row, with nothing else changed
    result.current.editStarting.current = true;
    const second = drawing();
    const after = result.current.draw(
      props,
      rows,
      String,
      always,
      1,
      second.draw,
    );
    // Then only that row is drawn again, and the others are the rows drawn before
    expect(second.drawn).toEqual(["b"]);
    expect(after[0]).toBe(before[0]);
    expect(after[2]).toBe(before[2]);
    // And when an edit starts in the third, the second is drawn again too
    result.current.editStarting.current = true;
    const third = drawing();
    result.current.draw(props, rows, String, always, 2, third.draw);
    expect(third.drawn).toEqual(["b", "c"]);
  });

  it("always draws again a row it may not reuse, such as a new row", () => {
    // Given rows drawn once
    const { result } = rowsDrawn();
    const props = { records: rows };
    result.current.draw(props, rows, String, always, undefined, drawing().draw);
    // When an edit starts in the first row, the third one not to be reused
    result.current.editStarting.current = true;
    const again = drawing();
    result.current.draw(
      props,
      rows,
      String,
      (row) => row !== "c",
      0,
      again.draw,
    );
    // Then the third is drawn again with the first
    expect(again.drawn).toEqual(["a", "c"]);
  });

  it.each([
    ["no edit starts, with a handler changed", true, true],
    ["what the table was given or keeps changes", false, true],
    ["the table's state changes", true, false],
  ])("draws every row again when %s", (change, sameProps, sameState) => {
    // Given rows drawn once
    const state = { problem: undefined };
    const { result, rerender } = rowsDrawn(state);
    const props = { records: rows };
    result.current.draw(props, rows, String, always, undefined, drawing().draw);
    // When the rows are drawn again with that change
    if (!sameState) rerender({ given: { problem: "Name needed" } });
    const noEdit = change.startsWith("no edit starts");
    result.current.editStarting.current = !noEdit;
    const again = drawing();
    result.current.draw(
      sameProps
        ? noEdit
          ? { ...props, onRow: () => undefined }
          : props
        : { records: [...rows] },
      rows,
      String,
      always,
      undefined,
      again.draw,
    );
    // Then every row is drawn
    expect(again.drawn).toEqual(rows);
  });

  it("draws again only the row whose menu opens, then the one whose menu closes", () => {
    // Given rows drawn once with no menu open
    const props = { records: rows };
    const { result, rerender } = rowsDrawn({ menuFor: undefined });
    const before = result.current.draw(
      props,
      rows,
      String,
      always,
      undefined,
      drawing().draw,
    );
    // When the second row's menu opens
    rerender({ given: { menuFor: { key: "b", place: "end" } } });
    const opened = drawing();
    const after = result.current.draw(
      props,
      rows,
      String,
      always,
      undefined,
      opened.draw,
    );
    // Then only that row is drawn again
    expect(opened.drawn).toEqual(["b"]);
    expect(after[0]).toBe(before[0]);
    // And once it closes, only that row is drawn again
    rerender({ given: { menuFor: undefined } });
    const closed = drawing();
    result.current.draw(props, rows, String, always, undefined, closed.draw);
    expect(closed.drawn).toEqual(["b"]);
  });

  it.each([
    ["anything else in the table's state", { problem: "Name needed" }],
    ["the edit", { editingAt: { row: 0, column: 0 } }],
  ])("draws every row again when a menu opens as %s changes", (_, other) => {
    // Given rows drawn once with no menu open
    const props = { records: rows };
    const { result, rerender } = rowsDrawn({
      menuFor: undefined,
      problem: undefined,
      editingAt: undefined,
    });
    result.current.draw(props, rows, String, always, undefined, drawing().draw);
    // When a menu opens as that changes too
    rerender({
      given: {
        menuFor: { key: "b", place: "end" },
        problem: undefined,
        editingAt: undefined,
        ...other,
      },
    });
    const again = drawing();
    result.current.draw(props, rows, String, always, undefined, again.draw);
    // Then every row is drawn
    expect(again.drawn).toEqual(rows);
  });

  it("reuses every row when nothing they're drawn from changes, as when React draws twice", () => {
    // Given rows drawn once
    const { result } = rowsDrawn();
    const props = { records: rows, onRow: () => undefined };
    const before = result.current.draw(
      props,
      rows,
      String,
      always,
      undefined,
      drawing().draw,
    );
    // When they're drawn again from the same
    const again = drawing();
    const after = result.current.draw(
      props,
      rows,
      String,
      always,
      undefined,
      again.draw,
    );
    // Then none is drawn
    expect(again.drawn).toEqual([]);
    expect(after[1]).toBe(before[1]);
  });
});
