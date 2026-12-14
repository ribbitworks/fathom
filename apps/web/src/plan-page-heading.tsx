// SPDX-License-Identifier: Apache-2.0

// The heading of the plan's pages: Projects' tabs, the switch between a table and its timeline, with
// Features' board between them, and the buttons that add a column or a record.

import type { PlanMode, Show } from "@fathom/shared";
import { Button } from "@mantine/core";
import { planModes } from "./feature-board.ts";
import { HeadingTabs, ModeSwitch, PageHeader } from "./page-header.tsx";
import type { AddButtonUse, TurnedOffControl } from "./turned-off.tsx";
import { wordsOf } from "./plan-table.tsx";
import { type PlanTab, projectTabs } from "./projects.ts";
import {
  TableModeSwitch,
  type TimelineSwitch,
  timelineMode,
} from "./timeline-switch.tsx";

export const newButtonId = "projects-new";
export const newColumnId = "features-new-column";
export const tabsId = "projects-tabs";

export function PlanPageHeading({
  title,
  tabbed,
  tab,
  mode,
  onMode,
  timeline,
  canEditColumns,
  canEdit,
  show,
  columnsReady,
  columnsFull,
  newReady,
  onTab,
  onNewColumn,
  onNew,
}: {
  title: string;
  tabbed: boolean;
  tab: PlanTab;
  mode: PlanMode;
  // Switches between the table, Features' board and the table's timeline, where the page offers
  // more than one.
  onMode: ((mode: PlanMode) => void) | undefined;
  timeline: TimelineSwitch;
  canEditColumns: boolean;
  canEdit: boolean;
  show: Show;
  columnsReady: boolean;
  columnsFull: TurnedOffControl;
  newReady: boolean;
  onTab: (next: PlanTab) => void;
  onNewColumn: () => void;
  onNew: () => void;
}) {
  return (
    <PageHeader
      title={title}
      beside={
        onMode !== undefined &&
        (tab === "features" ? (
          <ModeSwitch
            modes={timeline.offered ? [...planModes, timelineMode] : planModes}
            // Table while the timeline asked for isn't offered, as the page shows then.
            mode={mode === "timeline" && !timeline.offered ? "table" : mode}
            onMode={onMode}
          />
        ) : (
          timeline.offered && (
            <TableModeSwitch
              offered
              mode={mode === "timeline" ? mode : undefined}
              onMode={onMode}
            />
          )
        ))
      }
      tabSwitch={
        tabbed && onMode !== undefined ? (
          <TableModeSwitch offered mode={undefined} onMode={onMode} />
        ) : undefined
      }
      tabs={
        tabbed ? (
          <HeadingTabs
            id={tabsId}
            label={`${title} tables`}
            tabs={projectTabs.map((one) => ({
              value: one,
              label: wordsOf(one).label,
            }))}
            tab={tab}
            onTab={onTab}
          />
        ) : undefined
      }
      action={
        <PlanActions
          tab={tab}
          editsColumns={canEditColumns}
          canEdit={canEdit}
          // The live records alone are read only.
          addsRecords={canEdit && show !== "live"}
          column={{
            id: newColumnId,
            ...columnsFull,
            disabled: !columnsReady || columnsFull.disabled,
            onClick: onNewColumn,
          }}
          add={{ id: newButtonId, disabled: !newReady, onClick: onNew }}
        />
      }
      // Each tab's buttons as a role that may add records sees them on some view of it.
      tabActions={
        tabbed
          ? projectTabs.map((one) => (
              <PlanActions
                key={one}
                tab={one}
                editsColumns={canEditColumns}
                canEdit={canEdit}
                addsRecords={canEdit}
              />
            ))
          : undefined
      }
    />
  );
}

// The buttons that add a column or a record on a tab, given with no ids or handlers where they are
// only measured. Given as they are, with no wrapper, since an empty one would add the heading's gap
// after the Export icon.
function PlanActions({
  tab,
  editsColumns,
  canEdit,
  addsRecords,
  column,
  add,
}: {
  tab: PlanTab;
  editsColumns: boolean;
  canEdit: boolean;
  addsRecords: boolean;
  column?: AddButtonUse;
  add?: AddButtonUse;
}) {
  return (
    <>
      {editsColumns && (
        <Button variant={canEdit ? "default" : "filled"} {...column}>
          New column
        </Button>
      )}
      {addsRecords && (
        <Button variant="filled" {...add}>
          New {wordsOf(tab).one}
        </Button>
      )}
    </>
  );
}
