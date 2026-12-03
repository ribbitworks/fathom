// SPDX-License-Identifier: Apache-2.0

// Handlers and values kept the same while their component is shown, calling the latest handlers
// given, or while a value reads the same, so what they are passed to needn't be drawn again whenever
// the component is.

import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";

// Only for a handler events call, never one called while drawing, which would see the one before.
export function useSteady<Args extends unknown[], Result>(
  latest: (...args: Args) => Result,
): (...args: Args) => Result {
  const kept = useRef(latest);
  useLayoutEffect(() => {
    kept.current = latest;
  });
  return useCallback((...args: Args) => kept.current(...args), []);
}

// A handler that may not be given, steady while it is, and none while it isn't.
export function useSteadyGiven<Args extends unknown[], Result>(
  latest: ((...args: Args) => Result) | undefined,
): ((...args: Args) => Result) | undefined {
  const steady = useSteady((...args: Args) =>
    (latest as (...args: Args) => Result)(...args),
  );
  return latest === undefined ? undefined : steady;
}

// Each object given, by a number of its own, so objects that read the same still differ.
const identities = new WeakMap<object, number>();
let identitiesGiven = 0;

const identityOf = (value: unknown): unknown => {
  if (typeof value !== "object" || value === null) return value;
  const known = identities.get(value);
  if (known !== undefined) return { object: known };
  identitiesGiven += 1;
  const made = identitiesGiven;
  identities.set(value, made);
  return { object: made };
};

// An object of handlers, such as a table's actions, the same while it has the same members and its
// other values are the same, each handler calling the latest one given. Only for handlers events
// call, as useSteady.
export function useSteadyMethods<Methods extends object>(
  given: Methods,
): Methods {
  const kept = useRef(given);
  useLayoutEffect(() => {
    kept.current = given;
  });
  // Calls the latest handler of a name, which the forwarding handlers do when called.
  const call = useCallback(
    (key: string, args: unknown[]) =>
      (
        new Map(Object.entries(kept.current)).get(key) as (
          ...args: unknown[]
        ) => unknown
      )(...args),
    [],
  );
  // The members it has, by name, with each value that isn't a handler, which change what it is:
  // a simple value as it is, and any other by its identity.
  const entries = Object.entries(given) as [string, unknown][];
  const shapeKey = JSON.stringify(
    entries.map(([key, value]) =>
      typeof value === "function" ? key : [key, identityOf(value)],
    ),
  );
  return useMemo(
    () =>
      Object.fromEntries(
        entries.map(([key, value]) => [
          key,
          typeof value === "function"
            ? // Called only when the handler is, never while drawing.
              // eslint-disable-next-line react-hooks/refs
              (...args: unknown[]) => call(key, args)
            : value,
        ]),
      ) as Methods,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [shapeKey, call],
  );
}

// What a page makes from its data, such as its table, the same while what it's made from is, its
// handlers calling the latest ones given. Anything else it reads must be in what it's made from.
export interface Making<Made, Handlers extends object> {
  make: (handlers: Handlers) => Made;
  handlers: Handlers;
  from: readonly unknown[];
}

export function useMade<Made, Handlers extends object>({
  make,
  handlers,
  from,
}: Making<Made, Handlers>): Made {
  const steady = useSteadyMethods(handlers);
  const [kept, setKept] = useState(from);
  const same =
    kept.length === from.length &&
    kept.every((one, index) => Object.is(one, from.at(index)));
  if (!same) setKept(from);
  const madeFrom = same ? kept : from;
  // What it's made from stands for all that making it reads.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => make(steady), [steady, madeFrom]);
}

// A value, such as a view kept in the address, the same object while it reads the same, though
// given anew, as a change of address gives it.
export function useSteadyValue<Value>(given: Value): Value {
  const [kept, setKept] = useState(given);
  if (kept !== given && JSON.stringify(kept) !== JSON.stringify(given)) {
    setKept(given);
    return given;
  }
  return kept;
}
