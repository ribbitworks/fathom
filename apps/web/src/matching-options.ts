// SPDX-License-Identifier: Apache-2.0

// Finds the options of a list of choices that hold the words typed.

import { matchesWords, searchWords } from "@fathom/shared";
import type { Option } from "./choice-picker.tsx";

type TextOf<Item> = (option: Item) => Pick<Option, "label" | "description">;

interface Match<Item> {
  option: Item;
  named: boolean;
}

// Matches on the name come first, so Enter picks the manager typed, not someone described as
// reporting to them.
function matches<Item>(
  options: readonly Item[],
  wanted: readonly string[],
  textOf: TextOf<Item>,
): Match<Item>[] {
  return options
    .flatMap((option) => {
      const { label, description = "" } = textOf(option);
      return matchesWords(`${label} ${description}`, wanted)
        ? [{ option, named: matchesWords(label, wanted) }]
        : [];
    })
    .sort((first, second) => Number(second.named) - Number(first.named));
}

export const matchingOptions = <Item>(
  options: readonly Item[],
  typed: string,
  textOf: TextOf<Item>,
): Item[] =>
  matches(options, searchWords(typed), textOf).map(({ option }) => option);

// The same for options under headings: a heading with a match on the name comes before one without.
export function matchingGroups<Item, Group extends { items: readonly Item[] }>(
  groups: readonly Group[],
  typed: string,
  textOf: TextOf<Item>,
): (Omit<Group, "items"> & { items: Item[] })[] {
  const wanted = searchWords(typed);
  const isNamed = (found: readonly Match<Item>[]) =>
    found.some(({ named }) => named);
  return groups
    .map((group) => ({ group, found: matches(group.items, wanted, textOf) }))
    .filter(({ found }) => found.length > 0)
    .sort(
      (first, second) =>
        Number(isNamed(second.found)) - Number(isNamed(first.found)),
    )
    .map(({ group, found }) => ({
      ...group,
      items: found.map(({ option }) => option),
    }));
}
