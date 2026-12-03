// SPDX-License-Identifier: Apache-2.0

// The switch on a page's title line between its table and the table's timeline of dates, shown only
// while the table offers a timeline, as the Date columns it shows say.

import type { TableMode } from "@fathom/shared";
import { type ReactNode, useMemo, useState } from "react";
import { ModeSwitch } from "./page-header.tsx";
import type { TableTimeline } from "./table-timeline.ts";

export const timelineMode = { value: "timeline", label: "Timeline" } as const;

const tableModes: readonly { value: TableMode; label: string }[] = [
  { value: "table", label: "Table" },
  timelineMode,
];

// Whether a page shows its table or the table's timeline, and switching between them, where it can.
export interface TableModeProps {
  mode?: TableMode | undefined;
  onMode?: ((mode: TableMode) => void) | undefined;
}

export interface TimelineSwitch {
  // Whether the table offers a timeline, so the page offers the switch.
  offered: boolean;
  // Whether the timeline shows in place of the table.
  shows: boolean;
  // What the shared table takes to offer the timeline and draw it.
  timeline: TableTimeline;
}

export function useTimelineSwitch(mode: string | undefined): TimelineSwitch {
  const [offered, setOffered] = useState(false);
  const asked = mode === "timeline";
  // The same while the mode is, as the table draws its rows again when it isn't.
  const timeline = useMemo(
    () => ({ shows: asked, onOffered: setOffered }),
    [asked],
  );
  return { offered, shows: offered && asked, timeline };
}

// The switch between Table and Timeline, for a page's title line, while the table offers a timeline.
export function TableModeSwitch({
  offered,
  mode,
  onMode,
}: {
  offered: boolean;
  mode: TableMode | undefined;
  onMode: (mode: TableMode) => void;
}): ReactNode {
  return (
    offered && (
      <ModeSwitch modes={tableModes} mode={mode ?? "table"} onMode={onMode} />
    )
  );
}
