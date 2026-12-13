// SPDX-License-Identifier: Apache-2.0

// Whether two lists hold the same items: in any order, for lists without repeats, or in the same
// order, each item the very same value.

export const sameItems = <Item>(
  one: readonly Item[],
  other: readonly Item[],
): boolean =>
  one.length === other.length && one.every((item) => other.includes(item));

export const sameOrder = (
  one: readonly unknown[],
  other: readonly unknown[],
): boolean =>
  one.length === other.length &&
  one.every((item, index) => Object.is(item, other.at(index)));
