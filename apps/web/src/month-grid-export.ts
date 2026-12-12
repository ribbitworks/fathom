// SPDX-License-Identifier: Apache-2.0

// What an export of one of Capacity's month grids holds and is recorded as.

import {
  classedDetails,
  type DataClasses,
  type MonthGridTable,
  monthGridTables,
} from "@fathom/shared";
import type { RecordTable } from "./record-table.ts";
import type { MonthRow } from "./team-months.tsx";

// What a reader is shown of the details a grid's export holds.
export interface GridExportAccess {
  dataClasses: DataClasses;
  seesHiringPlan: boolean;
}

// Every row's months are made from the grid's details, whatever rows are exported; planned hires'
// rows are the hiring plan too, to a reader sent the plan, as on People.
export function monthGridExport<Rec extends MonthRow>(
  grid: MonthGridTable,
  { dataClasses, seesHiringPlan }: GridExportAccess,
): NonNullable<RecordTable<Rec, unknown, unknown>["exported"]> {
  // The grid is one of the typed grids, each a key of the grids.
  // eslint-disable-next-line security/detect-object-injection
  const { details } = monthGridTables[grid];
  return {
    recordedAs: grid,
    held: (rows) =>
      classedDetails(
        [
          ...details,
          ...(seesHiringPlan && rows.some(({ plannedHire }) => plannedHire)
            ? (["hiringPlan"] as const)
            : []),
        ],
        dataClasses,
      ),
  };
}
