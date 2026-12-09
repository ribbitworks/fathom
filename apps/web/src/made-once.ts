// SPDX-License-Identifier: Apache-2.0

// Values made once for each set of records they're made from, kept while those records are held.

// A maker that makes a value from a source once, and again only when the source, or anything else
// the value is made by, changes.
export function madeOnce<Made>(): (
  source: object,
  by: readonly unknown[],
  make: () => Made,
) => Made {
  const made = new WeakMap<object, { by: readonly unknown[]; made: Made }>();
  return (source, by, make) => {
    const held = made.get(source);
    if (
      held !== undefined &&
      held.by.length === by.length &&
      held.by.every((one, index) => one === by.at(index))
    ) {
      return held.made;
    }
    const fresh = make();
    made.set(source, { by, made: fresh });
    return fresh;
  };
}
