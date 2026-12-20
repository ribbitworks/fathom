// SPDX-License-Identifier: Apache-2.0

// What each tab of the Releases page draws around its table: the shared table, with the timeline of
// the schedules its rows show above it.

import type { PlanColumns, ReleaseStream } from "@fathom/shared";
import type { ReactNode } from "react";
import { timelineClasses } from "./page-styles.ts";
import { RecordGrid } from "./record-grid.tsx";
import type {
  GridRecord,
  LinkedColumn,
  RecordActions,
} from "./record-table.ts";
import type { LayerRecord, ReleaseLayerForm } from "./release-layer.tsx";
import { TableTips } from "./table-tips.tsx";
import { releaseLayerRange } from "./timeline.ts";
import { TimelineView } from "./timeline-view.tsx";

// Where every tab keeps the timeline's zoom in the browser, so each opens at the zoom last chosen.
export const releasesTimelineZoomKey = "fathom-releases-timeline-zoom";

type GridProps<Rec extends GridRecord> = Parameters<
  typeof RecordGrid<Rec, never, undefined>
>[0];

// The columns added to a tab's table, and what those who may set them up do to them.
export interface AddedToTable {
  added: PlanColumns;
  canEdit: boolean;
  actions: Pick<
    RecordActions<GridRecord, never, undefined>,
    "editColumn" | "removeColumn" | "discardColumn" | "resubmitColumn"
  >;
  // One a link opens the menu of, if any.
  linked: LinkedColumn | undefined;
}

export function ReleasesTabTable<Rec extends GridRecord>({
  empty,
  reason,
  day,
  layerForm,
  timelineOf,
  everyStream,
  onOpenMark,
  ...grid
}: Omit<GridProps<Rec>, "above" | "underBar"> & {
  // Whether the tab has no records at all, when an empty timeline would show nothing.
  empty: boolean;
  // Why a heading button is turned off, above the table.
  reason?: ReactNode;
  day: string;
  layerForm: ReleaseLayerForm;
  // The schedules the timeline draws, from the rows the table shows.
  timelineOf: (shown: readonly Rec[]) => readonly ReleaseStream[];
  // Every schedule, whose days the timeline spans while the view shows none.
  everyStream: readonly ReleaseStream[];
  // Opens the record a mark on the timeline stands for.
  onOpenMark: (record: LayerRecord) => void;
}) {
  const everySpan = releaseLayerRange(everyStream);
  return (
    <TableTips>
      <RecordGrid
        {...grid}
        underBar={reason}
        above={
          // Without a cycle the timeline draws nothing, and its box would leave a gap above the table.
          empty || everySpan === undefined
            ? undefined
            : (shown) => (
                <div className={timelineClasses.releasesTimeline}>
                  <TimelineView
                    title="Timeline"
                    zoomKey={releasesTimelineZoomKey}
                    releaseStreams={timelineOf(shown)}
                    layerForm={layerForm}
                    onOpen={onOpenMark}
                    today={day}
                    spanWhileEmpty={everySpan}
                  />
                </div>
              )
        }
      />
    </TableTips>
  );
}
