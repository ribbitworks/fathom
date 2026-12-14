// SPDX-License-Identifier: Apache-2.0

// What an export of one of Capacity's month grids holds and is recorded as.

import {
  classedDetails,
  type DataClasses,
  type MonthGridTable,
  monthGridDetails,
} from "@fathom/shared";
import type { RecordTable } from "./record-table.ts";
import type { GridRow } from "./team-months.tsx";

// What a reader is shown of the details a grid's export holds.
export interface GridExportAccess {
  dataClasses: DataClasses;
  seesHiringPlan: boolean;
  seesEmployment: boolean;
}

// Every row's months are made from the grid's details, whatever rows are exported; planned hires
// named are the hiring plan too, to a reader sent the plan, as on People.
export function monthGridExport<Rec extends GridRow>(
  grid: MonthGridTable,
  { dataClasses, seesHiringPlan, seesEmployment }: GridExportAccess,
  namesHires: (rows: readonly Rec[]) => boolean,
): NonNullable<RecordTable<Rec, unknown, unknown>["exported"]> {
  const details = monthGridDetails(grid, seesEmployment);
  return {
    recordedAs: grid,
    held: (rows) =>
      classedDetails(
        [
          ...details,
          ...(seesHiringPlan && namesHires(rows)
            ? (["hiringPlan"] as const)
            : []),
        ],
        dataClasses,
      ),
  };
}
