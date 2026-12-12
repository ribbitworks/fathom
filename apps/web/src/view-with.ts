// SPDX-License-Identifier: Apache-2.0

// A table's view with one of its settings changed: a column's width, decimal places or unit, one of
// its page's choices, or the filters it keeps.

import { columnWidths, type ViewChoices } from "@fathom/shared";
import type { View } from "./table-view.ts";

// Whether a value for each column holds any.
export const hasEntries = <Value>(
  byColumn: Record<string, Value> | undefined,
): byColumn is Record<string, Value> =>
  byColumn !== undefined && Object.keys(byColumn).length > 0;

// A value for each column with one column's set, or, given none, taken out; none once none is left.
function withEntry<Value>(
  byColumn: Record<string, Value> | undefined,
  key: string,
  value: Value | undefined,
): Record<string, Value> | undefined {
  const entries = Object.fromEntries([
    ...Object.entries(byColumn ?? {}).filter(([other]) => other !== key),
    ...(value === undefined ? [] : [[key, value] as const]),
  ]);
  return hasEntries(entries) ? entries : undefined;
}

// How far one step from the keyboard or a column's menu widens or narrows a column, in pixels.
export const widthStep = 16;

// A width for a column, in whole pixels, between the least and most a width may be, and no wider
// than `widest`, such as the most a frozen column may take.
export function widthWithin(wanted: number, widest = Infinity): number {
  return Math.round(
    Math.max(columnWidths.least, Math.min(wanted, columnWidths.most, widest)),
  );
}

// The view with a column's width set, or, given none, left to fit what the column holds.
export function withWidth(
  view: View,
  key: string,
  width: number | undefined,
): View {
  return { ...view, widths: withEntry(view.widths, key, width) };
}

// The view with only the filters whose keys it keeps.
export const withoutFilters = (
  view: View,
  keep: (key: string) => boolean,
): View => ({
  ...view,
  filters: Object.fromEntries(
    Object.entries(view.filters).filter(([key]) => keep(key)),
  ),
});

// The view with a column's numbers shown to a number of decimal places, or, given none, to as many
// as it starts with.
export function withPlaces(
  view: View,
  key: string,
  places: number | undefined,
): View {
  return { ...view, places: withEntry(view.places, key, places) };
}

// The view with a column shown in a unit, or, given none, in its first.
export function withUnit(
  view: View,
  key: string,
  unit: string | undefined,
): View {
  return { ...view, units: withEntry(view.units, key, unit) };
}

// The view with one of its page's choices set, or, given none, taken out.
export function withChoice(
  view: View,
  key: string,
  value: string | undefined,
): View {
  return {
    ...view,
    choices: withEntry<ViewChoices[string]>(view.choices, key, value),
  };
}
