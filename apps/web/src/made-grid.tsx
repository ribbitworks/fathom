// SPDX-License-Identifier: Apache-2.0

// The shared table for a page that makes its table as it draws: the table is made again only when
// what it's made from changes, so drawing the page again draws none of its rows.

import { RecordGrid } from "./record-grid.tsx";
import type {
  GridRecord,
  RecordGridProps,
  RecordTable,
} from "./record-table.ts";
import { type Making, useMade } from "./steady.ts";

export type MakingTable<
  Rec extends GridRecord,
  Change,
  Request,
  Handlers extends object,
> = Making<RecordTable<Rec, Change, Request>, Handlers>;

export type MadeGridProps<
  Rec extends GridRecord,
  Change,
  Request,
  Handlers extends object,
> = Omit<RecordGridProps<Rec, Change, Request>, "table"> & {
  making: MakingTable<Rec, Change, Request, Handlers>;
};

export function MadeGrid<
  Rec extends GridRecord,
  Change,
  Request,
  Handlers extends object,
>({ making, ...props }: MadeGridProps<Rec, Change, Request, Handlers>) {
  return <RecordGrid {...props} table={useMade(making)} />;
}
