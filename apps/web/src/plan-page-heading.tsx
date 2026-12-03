// SPDX-License-Identifier: Apache-2.0

// The heading of the plan's pages: Projects' tabs or Features' switch between its table and board,
// and the buttons that add a column or a record.

import type { PlanMode, Show } from "@fathom/shared";
import { Button } from "@mantine/core";
import { planModes } from "./feature-board.ts";
import { HeadingTabs, ModeSwitch, PageHeader } from "./page-header.tsx";
import { editsColumnsOn } from "./plan-page-settings.ts";
import { wordsOf } from "./plan-table.tsx";
import { type PlanTab, projectTabs } from "./projects.ts";

export const newButtonId = "projects-new";
export const newColumnId = "features-new-column";
export const tabsId = "projects-tabs";

export function PlanPageHeading({
  title,
  tabbed,
  tab,
  mode,
  onMode,
  canEditColumns,
  canEdit,
  show,
  columnsReady,
  newReady,
  onTab,
  onNewColumn,
  onNew,
}: {
  title: string;
  tabbed: boolean;
  tab: PlanTab;
  mode: PlanMode;
  // Switches Features between its table and its board, where the page offers both.
  onMode: ((mode: PlanMode) => void) | undefined;
  canEditColumns: boolean;
  canEdit: boolean;
  show: Show;
  columnsReady: boolean;
  newReady: boolean;
  onTab: (next: PlanTab) => void;
  onNewColumn: () => void;
  onNew: () => void;
}) {
  return (
    <PageHeader
      title={title}
      beside={
        !tabbed &&
        tab === "features" &&
        onMode !== undefined && (
          <ModeSwitch modes={planModes} mode={mode} onMode={onMode} />
        )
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
          editsColumns={editsColumnsOn(tab, canEditColumns)}
          canEdit={canEdit}
          // The live records alone are read only.
          addsRecords={canEdit && show !== "live"}
          column={{
            id: newColumnId,
            disabled: !columnsReady,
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
                editsColumns={editsColumnsOn(one, canEditColumns)}
                canEdit={canEdit}
                addsRecords={canEdit}
              />
            ))
          : undefined
      }
    />
  );
}

interface ButtonUse {
  id: string;
  disabled: boolean;
  onClick: () => void;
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
  column?: ButtonUse;
  add?: ButtonUse;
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
