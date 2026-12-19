// SPDX-License-Identifier: Apache-2.0

// A stored value in words, by what it is rather than which field holds it, so the server and the
// browser word a day, a month or a cycle alike, each in its own language.

import { type AllocationMonths, percentageIn } from "./allocations.ts";
import { isDay, isMonth } from "./days.ts";

// What a value is: a day, such as 2027-03-01; a month, such as 2027-03; or a cycle, kept as the day
// it starts.
export type ValueKind = "day" | "month" | "cycle";

// How a value of each kind is put: the server's sentences in English, the browser in its reader's
// language; and a cycle by its name, where its schedule is known.
export interface ValueWording {
  day: (day: string) => string;
  month: (month: string) => string;
  cycle?: ((startsOn: string) => string | undefined) | undefined;
}

// A value in words, or none for one that isn't of its kind, which shows as stored. A cycle whose
// name isn't known reads as the day it starts.
export function valueInWords(
  kind: ValueKind,
  value: string,
  wording: ValueWording,
): string | undefined {
  if (kind === "month") {
    return isMonth(value) ? wording.month(value) : undefined;
  }
  const named = kind === "cycle" ? wording.cycle?.(value) : undefined;
  return named ?? (isDay(value) ? wording.day(value) : undefined);
}

// The months an allocation's change gives another percentage, each as the percentage in force from
// it on one side, such as "75% from Dec 2026", or "0%" where it stops; every month it names where
// none changes what is in force, or no other side is given.
export function changedMonthsInWords(
  months: AllocationMonths,
  other: AllocationMonths | undefined,
  wording: Pick<ValueWording, "month">,
): string[] {
  const theirs = { ...other };
  const named = [...new Set([...Object.keys(months), ...Object.keys(theirs)])]
    .sort()
    .filter(
      (month) => percentageIn(months, month) !== percentageIn(theirs, month),
    );
  return (named.length === 0 ? Object.keys(months).sort() : named).map(
    (month) =>
      `${String(percentageIn(months, month) ?? 0)}% from ${wording.month(month)}`,
  );
}
