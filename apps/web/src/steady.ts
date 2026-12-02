// SPDX-License-Identifier: Apache-2.0

// A handler kept the same while its component is shown, calling the latest one given, so what it is
// passed to needn't be drawn again whenever the component is.

import { useCallback, useLayoutEffect, useRef } from "react";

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
