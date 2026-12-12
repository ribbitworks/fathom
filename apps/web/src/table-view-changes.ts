// SPDX-License-Identifier: Apache-2.0

// How the menus change a table's view: replacing it, and its sorting, group order and filters.

import {
  type Filter,
  isActive,
  type TableColumn,
  type View,
} from "./table-view.ts";
import { withoutFilters } from "./view-with.ts";
import type { GroupsHold } from "./row-groups.ts";

// Changes the view, replacing the current address rather than adding to its history when asked, and
// on a page showing a day, going back to today when asked, as clearing the view does.
export type ChangeView = (
  view: View,
  replace?: boolean,
  toToday?: boolean,
) => void;

// A column as the controls need it, whatever its rows.
export type AnyColumn = Pick<
  TableColumn<never>,
  | "key"
  | "label"
  | "kind"
  | "choices"
  | "multiple"
  | "emptyLabel"
  | "retiredLabel"
  | "required"
  | "blankMeansNo"
  | "filterable"
  | "unit"
  | "places"
  | "lengths"
  | "dataClass"
  | "hiddenAtFirst"
  | "choiceColour"
>;

// The two orders a grouping's groups run in, by what the groups are: as ranked, then reversed.
export const groupOrderNames: Record<GroupsHold, [string, string]> = {
  time: ["Earliest first", "Latest first"],
  names: ["A to Z", "Z to A"],
  list: ["List order", "Reverse list order"],
};

// The view without a column's sort.
export function unsorted(view: View, key: string): View {
  return { ...view, sort: view.sort.filter((level) => level.key !== key) };
}

// A filter with one part set, or taken out when undefined.
export function withPart<Part extends keyof Filter>(
  filter: Filter,
  part: Part,
  value: Filter[Part] | undefined,
): Filter {
  return {
    ...Object.fromEntries(
      Object.entries(filter).filter(([name]) => name !== part),
    ),
    ...(value === undefined ? {} : { [part]: value }),
  };
}

export function withFilter(
  view: View,
  key: string,
  filter: Filter | undefined,
): View {
  const { filters } = withoutFilters(view, (other) => other !== key);
  return {
    ...view,
    filters:
      filter && isActive(filter) ? { ...filters, [key]: filter } : filters,
  };
}
