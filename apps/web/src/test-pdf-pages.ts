// SPDX-License-Identifier: Apache-2.0

// The browser's watching of a PDF's pages, as the tests drive it: each page told when it nears the
// pages' box's view or leaves it, and the box told when its size changes.

import { act } from "@testing-library/react";
import { vi } from "vitest";

type Seen = (entries: { isIntersecting: boolean }[]) => void;

export interface Watched {
  // The options the page given is watched with.
  options: (target: Element) => IntersectionObserverInit | undefined;
  near: (target: Element, isNear: boolean) => void;
  resized: (target: Element) => void;
}

export function watchingPages(): Watched {
  const watching = new Map<Element, { seen: Seen; options: object }>();
  const sizes = new Map<Element, () => void>();
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      readonly seen: Seen;
      readonly options: object;
      readonly targets: Element[] = [];
      constructor(seen: Seen, options: object) {
        this.seen = seen;
        this.options = options;
      }
      observe(target: Element) {
        this.targets.push(target);
        watching.set(target, { seen: this.seen, options: this.options });
      }
      disconnect() {
        for (const target of this.targets) {
          if (watching.get(target)?.seen === this.seen) watching.delete(target);
        }
      }
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      readonly changed: () => void;
      constructor(changed: () => void) {
        this.changed = changed;
      }
      observe(target: Element) {
        sizes.set(target, this.changed);
      }
      unobserve() {}
      disconnect() {}
    },
  );
  return {
    options: (target) => watching.get(target)?.options,
    near: (target, isNear) => {
      act(() => {
        watching.get(target)?.seen([{ isIntersecting: isNear }]);
      });
    },
    resized: (target) => {
      act(() => {
        sizes.get(target)?.();
      });
    },
  };
}
