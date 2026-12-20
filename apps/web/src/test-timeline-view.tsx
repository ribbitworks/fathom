// SPDX-License-Identifier: Apache-2.0

// The shared timeline drawn for its tests, in a view of a set width, opening at Month.

import type { ReleaseStream } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, vi } from "vitest";
import type { ReleaseLayerForm } from "./release-layer.tsx";
import { fictionalStream } from "./test-releases.ts";
import { testTheme } from "./test-support.tsx";
import type { DayRange, TimelineRow } from "./timeline.ts";
import { TimelineView } from "./timeline-view.tsx";

// The view leaves 540 pixels for the tracks beside the rows' labels, and Month shows 180 days
// across them: three pixels a day.
export const room = 540;
// The rows' labels' column beside the tracks.
export const names = 180;
export const zoomKey = "fathom-test-timeline-zoom";

// Opens each test of the file calling it at Month, in a view of that width.
export function atMonth(): void {
  beforeEach(() => {
    localStorage.setItem(zoomKey, '"month"');
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(
      () => names + room,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.removeItem(zoomKey);
  });
}

export function showTimeline({
  streams = [fictionalStream()],
  rows,
  today = "2027-06-15",
  layerForm = "releases",
}: {
  streams?: ReleaseStream[];
  rows?: { name: string; range: DayRange; rows: TimelineRow[] };
  today?: string;
  layerForm?: ReleaseLayerForm;
} = {}) {
  render(
    <MantineProvider theme={testTheme}>
      <TimelineView
        title="Fictional Timeline"
        zoomKey={zoomKey}
        releaseStreams={streams}
        layerForm={layerForm}
        rows={rows}
        today={today}
      />
    </MantineProvider>,
  );
  return screen.getByRole("region", { name: "Fictional Timeline" });
}
