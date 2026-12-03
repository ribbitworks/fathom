// SPDX-License-Identifier: Apache-2.0

// Tests for a timeline's marks from the keyboard, with a release layer's: one Tab stop, moved among by
// the arrow keys, Home and End in the order they are across the timeline.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fictionalCycle,
  fictionalRelease,
  fictionalStream,
} from "./test-releases.ts";
import { testTheme } from "./test-support.tsx";
import { cycleChoiceId } from "./projects.ts";
import type { ReleaseLayerForm } from "./release-layer.tsx";
import { TimelineView } from "./timeline-view.tsx";

const zoomKey = "fathom-test-timeline-marks-zoom";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(900);
  // Each mark is where its list item is drawn across the timeline.
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      const left = this.closest("li")?.style.left ?? "";
      return { left: Number.parseFloat(left) || 0 } as DOMRect;
    },
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.removeItem(zoomKey);
});

// Two schedules: one with two cycles and a release shipping in the first, one with a single cycle.
const streams = [
  fictionalStream({
    id: "s1",
    cycles: [
      fictionalCycle("27.1", "2027-01-01", "2027-03-31"),
      fictionalCycle("27.2", "2027-04-01", "2027-06-30"),
    ],
    releases: [fictionalRelease({ shipsOn: "2027-02-15" })],
  }),
  fictionalStream({
    id: "s2",
    name: "Fictional Minors",
    cycles: [fictionalCycle("M1", "2027-04-01", "2027-06-30")],
  }),
];

const onOpen = vi.fn();
const timeline = (layerForm: ReleaseLayerForm, shown = streams) => (
  <MantineProvider theme={testTheme}>
    <TimelineView
      title="Fictional Timeline"
      zoomKey={zoomKey}
      releaseStreams={shown}
      layerForm={layerForm}
      today="2027-02-01"
      onOpen={onOpen}
    />
  </MantineProvider>
);

const marks = () => [
  ...document.querySelectorAll<HTMLElement>("[data-timeline-mark]"),
];
const mark = (name: RegExp) => screen.getByRole("button", { name });

describe("a timeline's marks from the keyboard", () => {
  it("are one Tab stop, the arrow keys, Home and End moving among them in their order across", async () => {
    render(timeline("cycles"));
    const first = mark(/^27\.1, /);
    const ships = mark(/^Fictional One ships/);
    const second = mark(/^27\.2, /);
    const minors = mark(/^M1, /);
    expect(marks().filter(({ tabIndex }) => tabIndex === 0)).toEqual([first]);

    first.focus();
    const moves: [string, HTMLElement][] = [
      // The release ships between the two cycles' starts, though it is drawn after them.
      ["{ArrowRight}", ships],
      ["{ArrowRight}", second],
      ["{ArrowRight}", second],
      ["{ArrowDown}", minors],
      ["{ArrowUp}", second],
      ["{Home}", first],
      ["{End}", second],
      // With Alt held, a key is the browser's.
      ["{Alt>}{ArrowLeft}{/Alt}", second],
    ];
    for (const [keys, reached] of moves) {
      await userEvent.keyboard(keys);
      expect(document.activeElement).toBe(reached);
    }
    expect(marks().filter(({ tabIndex }) => tabIndex === 0)).toEqual([second]);

    await userEvent.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledWith({
      kind: "cycle",
      id: cycleChoiceId("s1", "2027-04-01"),
    });
  });

  it("give Tab back to the first drawn once the one last focused leaves, and to one drawn above it since", () => {
    const { rerender } = render(timeline("cycles", streams.slice(1)));
    const stops = () =>
      marks()
        .filter(({ tabIndex }) => tabIndex === 0)
        .map(({ textContent }) => textContent);
    expect(stops()).toEqual([expect.stringMatching(/^M1, /)]);

    // Never focused, M1 gives way to a schedule drawn above it.
    rerender(timeline("cycles", streams));
    expect(stops()).toEqual([expect.stringMatching(/^27\.1, /)]);

    mark(/^M1, /).focus();
    rerender(timeline("cycles", streams));
    expect(stops()).toEqual([expect.stringMatching(/^M1, /)]);

    rerender(timeline("cycles", streams.slice(0, 1)));
    expect(marks().length).toBeGreaterThan(1);
    expect(stops()).toEqual([expect.stringMatching(/^27\.1, /)]);
  });
});
