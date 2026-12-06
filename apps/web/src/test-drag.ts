// SPDX-License-Identifier: Apache-2.0

// Dropping a dragged item in tests. Dragging needs a browser's layout, which the simulated browser
// lacks, so a test file mocks the drag-and-drop library with withDropCaught, and drops by calling
// the handler the page gave it.

import type * as DragAndDrop from "@hello-pangea/dnd";
import type { DropResult } from "@hello-pangea/dnd";
import { act } from "@testing-library/react";
import { createElement } from "react";

const caught: { onDragEnd?: (result: DropResult) => void } = {};

// The library with its context keeping the drop handler it is given: in a test file,
// vi.mock("@hello-pangea/dnd", async (importOriginal) =>
//   (await import("./test-drag.ts")).withDropCaught(importOriginal)).
export async function withDropCaught(
  importOriginal: () => Promise<unknown>,
): Promise<typeof DragAndDrop> {
  const actual = (await importOriginal()) as typeof DragAndDrop;
  return {
    ...actual,
    DragDropContext: (props: Parameters<typeof actual.DragDropContext>[0]) => {
      caught.onDragEnd = props.onDragEnd as (result: DropResult) => void;
      return createElement(actual.DragDropContext, props);
    },
  };
}

// Drops the item dragged from one place in a list to another, or nowhere.
export function drop(
  list: string,
  item: string,
  from: number,
  to: number | null,
) {
  act(() => {
    caught.onDragEnd?.({
      draggableId: item,
      type: "DEFAULT",
      reason: "DROP",
      mode: "FLUID",
      combine: null,
      source: { index: from, droppableId: list },
      destination: to === null ? null : { index: to, droppableId: list },
    });
  });
}
