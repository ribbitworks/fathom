// SPDX-License-Identifier: Apache-2.0

// An estimate's cell: its amount in the unit the table shows, with the unit's code, and a tip, also
// read aloud, of the hours it is kept in.

import { VisuallyHidden } from "@mantine/core";
import { tipAttribute } from "./table-tips.tsx";
import { type ColumnUnit, unitAmountWords } from "./table-view.ts";

// The amount, then the hours behind it, read once where they say the same, as in hours.
const spoken = (amount: string, hours: string) =>
  amount === hours ? amount : `${amount}, ${hours}`;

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
        {spoken(unitAmountWords(shown, amount, unit), hours)}
      </VisuallyHidden>
    </span>
  );
}
