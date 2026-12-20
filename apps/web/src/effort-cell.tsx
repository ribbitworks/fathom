// SPDX-License-Identifier: Apache-2.0

// An estimate's cell: its amount in the unit the table shows, with the unit's code, and a tip, also
// read aloud after the amount, of the hours it is kept in; in hours, the hours are read once.

import { VisuallyHidden } from "@mantine/core";
import { effortColumnUnits } from "./effort.ts";
import { tipAttribute } from "./table-tips.tsx";
import { type ColumnUnit, unitAmountWords } from "./table-view.ts";

export function EffortCell({
  shown,
  amount,
  unit,
  hours,
}: {
  // The amount as the cell shows it, such as 0.5, and the number it is.
  shown: string;
  amount: number;
  unit: ColumnUnit;
  // The hours behind it, in words, such as 1 hour, rounded up.
  hours: string;
}) {
  return (
    <span {...{ [tipAttribute]: hours }}>
      <span aria-hidden>{`${shown} ${unit.code}`}</span>
      <VisuallyHidden>
        {unit.key === effortColumnUnits[0].key
          ? hours
          : `${unitAmountWords(shown, amount, unit)}, ${hours}`}
      </VisuallyHidden>
    </span>
  );
}
