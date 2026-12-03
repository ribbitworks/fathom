// SPDX-License-Identifier: Apache-2.0

// Tests for a timeline's row drawn whole once it nears the view: drawn at once when in reach as the
// timeline is first drawn, standing as its name until it nears the view otherwise, then drawn whole
// and kept, and drawn at once where the view can't be watched.

import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NearRow } from "./near-row.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// Stands in for the browser's watching of the view, giving what each watcher is told.
function watchingTheView() {
  const watchers: {
    told: (entries: { isIntersecting: boolean }[]) => void;
    disconnect: ReturnType<typeof vi.fn>;
  }[] = [];
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      disconnect = vi.fn();
      constructor(told: (entries: { isIntersecting: boolean }[]) => void) {
        watchers.push({ told, disconnect: this.disconnect });
      }
      observe() {
        return undefined;
      }
    },
  );
  return watchers;
}

// Puts the row as far down the page as given, the view being the top 600 pixels.
function placed(top: number) {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const row = this.tagName === "LI";
      return { top: row ? top : 0, bottom: row ? top + 44 : 600 } as DOMRect;
    },
  );
}

function showRow(inView = true) {
  render(
    <div {...(inView ? { "data-timeline-view": true } : {})}>
      <ul>
        <NearRow
          name="Fictional Row"
          label={<button type="button">Fictional label</button>}
          lanes={() => <span>Fictional lanes</span>}
          trackStyle={{}}
        />
      </ul>
    </div>,
  );
}

const drawnWhole = () =>
  screen.queryByText("Fictional lanes") !== null &&
  screen.queryByRole("button", { name: "Fictional label" }) !== null;

describe("a timeline's row", () => {
  it("is drawn whole at once where the view can't be watched", () => {
    showRow();
    expect(drawnWhole()).toBe(true);
  });

  it("is drawn whole before the timeline shows when in reach of the view", () => {
    watchingTheView();
    placed(1000);
    showRow();
    expect(drawnWhole()).toBe(true);
  });

  it("stands as its name until it nears the view, then is drawn whole and no longer watched", () => {
    const watchers = watchingTheView();
    placed(5000);
    showRow();
    expect(drawnWhole()).toBe(false);
    expect(screen.getByText("Fictional Row")).toBeDefined();
    const [watcher] = watchers;

    act(() => {
      watcher?.told([{ isIntersecting: false }]);
    });
    expect(drawnWhole()).toBe(false);

    act(() => {
      watcher?.told([{ isIntersecting: true }]);
    });
    expect(drawnWhole()).toBe(true);
    expect(watcher?.disconnect).toHaveBeenCalled();
    expect(watchers).toHaveLength(1);
  });

  it("waits for the watching when not in a timeline's view", () => {
    const watchers = watchingTheView();
    showRow(false);
    expect(drawnWhole()).toBe(false);
    expect(watchers).toHaveLength(1);
  });
});
