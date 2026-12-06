// SPDX-License-Identifier: Apache-2.0

// A long list that shows its first few, then a control for the rest: which items it shows, and the
// control's words; and what a folded section of the sidebar shows.

// The control's words, counting every item, as each long list's control reads.
export const showAllWords = (open: boolean, count: number): string =>
  open ? "Show less" : `Show all (${String(count)})`;

// Every item while the list is open or no longer than its first few; otherwise its first few, then
// any of the rest to keep shown, such as the current page, alone after them.
export function firstFewShown<Item>(
  items: readonly Item[],
  first: number,
  open: boolean,
  kept: (item: Item) => boolean,
): { shown: readonly Item[]; folds: boolean } {
  const folds = items.length > first;
  return {
    shown:
      open || !folds
        ? items
        : [...items.slice(0, first), ...items.slice(first).filter(kept)],
    folds,
  };
}

// What a folded section of the sidebar shows: its current page, or else the last page opened in it.
export function foldedShown<Entry extends { key: string; current: boolean }>(
  entries: readonly Entry[],
  last: string | undefined,
): readonly Entry[] {
  const current = entries.filter((entry) => entry.current);
  return current.length > 0
    ? current
    : entries.filter((entry) => entry.key === last);
}
