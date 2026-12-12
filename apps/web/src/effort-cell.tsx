// SPDX-License-Identifier: Apache-2.0

// An estimate's cell: its amount in the unit the table shows, with the unit's code, and a tip, also
// read aloud, of the hours it is kept in, or for a filled-in one where it comes from.

import { VisuallyHidden } from "@mantine/core";
import type { StandInSource } from "./record-detail-row.tsx";
import { tipAttribute } from "./table-tips.tsx";
import { type ColumnUnit, unitAmountWords } from "./table-view.ts";

export function EffortCell({
  shown,
  amount,
  unit,
  hours,
  source,
}: {
  // The amount as the cell shows it, such as 0.5, and the number it is.
  shown: string;
  amount: number;
  unit: ColumnUnit;
  // The hours behind it, in words, such as 1 hour, rounded up.
  hours: string;
  source?: StandInSource | undefined;
}) {
  const tip = source === undefined ? hours : `${source.words}\n${source.tip}`;
  return (
    <span {...{ [tipAttribute]: tip }}>
      <span aria-hidden>{`${shown} ${unit.code}`}</span>
      <VisuallyHidden>
        {source === undefined
          ? `${unitAmountWords(shown, amount, unit)}, ${hours}`
          : `${source.words}, ${source.tip}`}
      </VisuallyHidden>
    </span>
  );
}
