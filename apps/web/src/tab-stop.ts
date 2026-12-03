// SPDX-License-Identifier: Apache-2.0

// The one item of many that Tab reaches, kept outside what draws them, so moving it redraws only the
// item it leaves and the one it reaches, not every item.

import { useSyncExternalStore } from "react";

export interface TabStop {
  get: () => string | undefined;
  set: (id: string | undefined) => void;
  subscribe: (listener: () => void) => () => void;
}

export function tabStop(): TabStop {
  let current: string | undefined;
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set: (id) => {
      if (id === current) return;
      current = id;
      listeners.forEach((listener) => {
        listener();
      });
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

// Whether the item is the one Tab reaches, redrawing it only when that changes.
export const useIsTabStop = (stop: TabStop, id: string): boolean =>
  useSyncExternalStore(stop.subscribe, () => stop.get() === id);
