// SPDX-License-Identifier: Apache-2.0

// Whether two lists without repeats hold the same items, whatever their order.

export const sameItems = <Item>(
  one: readonly Item[],
  other: readonly Item[],
): boolean =>
  one.length === other.length && one.every((item) => other.includes(item));
