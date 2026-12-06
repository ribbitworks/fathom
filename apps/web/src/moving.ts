// SPDX-License-Identifier: Apache-2.0

// Moving items where people set an order: the step Alt with an arrow key asks for, the places a
// drag moved an item between, and how a dragged item looks.

import type { DropResult } from "@hello-pangea/dnd";

// One place up or down for Alt with the up or down arrow, alone; nothing for any other key.
export function stepOf(event: {
  key: string;
  altKey: boolean;
  metaKey: boolean;
  ctrlKey: boolean;
}): -1 | 1 | undefined {
  if (!event.altKey || event.metaKey || event.ctrlKey) return undefined;
  if (event.key === "ArrowUp") return -1;
  if (event.key === "ArrowDown") return 1;
  return undefined;
}

// Where a dragged item was, and where it was dropped, if somewhere new.
export function droppedPlaces(
  result: Pick<DropResult, "source" | "destination">,
): { from: number; to: number } | undefined {
  const from = result.source.index;
  const to = result.destination?.index ?? from;
  return to === from ? undefined : { from, to };
}

// An item's classes, with the lifted look added while it is being dragged.
export function liftedWhileDragging(
  base: string,
  dragging: boolean,
  lifted: string | undefined,
): string {
  return dragging ? `${base} ${String(lifted)}` : base;
}
