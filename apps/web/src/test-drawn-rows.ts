// SPDX-License-Identifier: Apache-2.0

// Counts the rows a page's table draws, for tests that it draws only those it needs to.

import { vi } from "vitest";
import type { GridRecord, RecordTable } from "./record-table.ts";

const drawn = vi.fn<(id: string) => void>();

export const drawnRows = () => new Set(drawn.mock.calls.map(([id]) => id));

export const forgetDrawnRows = () => {
  drawn.mockClear();
};

// A table whose second column counts each row it draws.
export const countingRows = <Rec extends GridRecord, Change, Request>(
  table: RecordTable<Rec, Change, Request>,
): RecordTable<Rec, Change, Request> => ({
  ...table,
  columnsFor: (...given) =>
    table.columnsFor(...given).map((column, index) =>
      index === 1
        ? {
            ...column,
            content: ({ id }: Rec) => {
              drawn(id);
              return id;
            },
          }
        : column,
    ),
});
