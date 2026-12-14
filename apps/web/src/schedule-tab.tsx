// SPDX-License-Identifier: Apache-2.0

// The Releases page's Schedules tab: the table of schedules, with a timeline above it and the
// selected schedule's details beside it.

import {
  type Asking,
  type DecidedKind,
  type PlanColumns,
  type ReleaseStream,
} from "@fathom/shared";
import { Button, Group, Menu } from "@mantine/core";
import { type ReactNode, useMemo } from "react";
import type { DraftSelection } from "./drafts.ts";
import type { CellChange } from "./cell-kinds.tsx";
import type { NoteOpening } from "./note-editing.tsx";
import { AddedValues } from "./release-added-values.tsx";
import type { SidePanel } from "./side-panel.tsx";
import { RecordPanel } from "./record-details.tsx";
import { noRecordActions } from "./record-table.ts";
import { RecordKey } from "./record-key.tsx";
import {
  markedDraft,
  setStreamRetired,
  slotDraft,
  streamRowFields,
  streamsShown,
  inShownOrder,
} from "./releases.ts";
import { type AddedToTable, ReleasesTabTable } from "./releases-tab-table.tsx";
import { hiddenUnlessShown, retiredChoice } from "./view-choices.ts";
import { markingDraft } from "./grid-drafts.ts";
import { notYetLive } from "./draft-marks.ts";
import {
  ownDraftActions,
  type TabChanges,
  type FeaturesAt,
  type PlannedFeatures,
  markOpener,
  type ShowIn,
  type ShowScheduleIn,
} from "./release-tabs.ts";
import {
  ScheduleCycles,
  ScheduleDetails,
  type ScheduleChange,
} from "./schedule-panel.tsx";
import { EndedBox, FactBox } from "./status-mark.tsx";
import {
  type ScheduleRows,
  scheduleRows,
  shownUnlessRetired,
  type StreamRow,
  streamRows,
  streamTable,
} from "./stream-table.tsx";
import type { ChangeView } from "./table-view-changes.ts";
import type { SavedViews } from "./views-menu.tsx";
import type { View } from "./table-view.ts";
import type { AnyRecordDraft } from "./record-drafts.ts";
import { useMade, useSteadyValue } from "./steady.ts";

const panelId = "release-stream-panel";

export const schedulePanelTitleId = "release-stream-panel-title";

// What can be done on the tab, for its panel and row menus.
export interface ScheduleActions {
  // A record's draft, whatever the view, which its marks are worked out from, so the Draft view
  // decides how they show.
  draftOf: (id: string) => AnyRecordDraft | undefined;
  canEditStreams: boolean;
  // Whether the user may change a schedule now: not while heldBack holds it, as while it is drafted
  // to be removed, or it is retired or drafted to be, when it is only restored.
  changeable: (stream: ReleaseStream) => boolean;
  // Asks for a change from a schedule's details.
  onChange: (stream: ReleaseStream, change: ScheduleChange) => void;
  run: TabChanges["run"];
  discard: TabChanges["discard"];
}

// Retires a schedule, or restores one retired, from its menu.
function RetireItem({
  stream,
  run,
}: {
  stream: ReleaseStream;
  run: ScheduleActions["run"];
}) {
  return (
    <Menu.Item
      onClick={() => {
        run(
          () => setStreamRetired(stream.id, !stream.retired),
          `Drafted ${stream.retired ? "restoring" : "retiring"} ${stream.name}.`,
        );
      }}
    >
      {stream.retired ? "Restore" : "Retire"}
    </Menu.Item>
  );
}

// The selected schedule, beside the table.
function StreamPanel({
  stream,
  rows,
  day,
  actions,
  narrow,
  onClose,
  planned,
  onFeatures,
  showIn,
  showScheduleIn,
  added,
  view,
  onValue,
  notes,
}: {
  // The columns added to Schedules, the view the table shows them in, and changing a value in one.
  added: PlanColumns;
  view: Pick<View, "show" | "units" | "places">;
  onValue: (change: CellChange) => void;
  // Opens a note in one, which the page holds.
  notes: NoteOpening;
  stream: ReleaseStream;
  rows: ScheduleRows;
  planned: PlannedFeatures | undefined;
  onFeatures: (at: FeaturesAt) => void;
  showIn: ShowIn;
  showScheduleIn: ShowScheduleIn;
  // Today, for whether the stream has ended.
  day: string;
  actions: ScheduleActions;
  narrow: boolean;
  onClose: () => void;
}) {
  const editable = actions.changeable(stream);
  const ownDraft = markingDraft(rows.drafted.draft, view.show);
  const onChange = (change: ScheduleChange) => {
    actions.onChange(stream, change);
  };
  return (
    <RecordPanel
      id={panelId}
      titleId={schedulePanelTitleId}
      recordId={stream.id}
      title={stream.name}
      subtitle={
        <RecordKey record={{ kind: "schedule", keyNumber: stream.keyNumber }} />
      }
      narrow={narrow}
      draft={slotDraft(
        actions.draftOf(stream.id),
        new Set([...streamRowFields, ...added.fields.map(({ id }) => id)]),
        stream.retired,
      )}
      nameDraft={actions.draftOf(stream.id)}
      facts={
        <>
          {/* A draft retiring the schedule says so in its own box. */}
          {stream.retired &&
            markedDraft(stream.draft, stream.retired)?.retiring ===
              undefined && <FactBox>Retired</FactBox>}
          <EndedBox stream={stream} day={day} />
        </>
      }
      onClose={onClose}
    >
      <ScheduleDetails
        key={`details-${stream.id}`}
        rows={rows}
        draft={ownDraft}
        day={day}
        canEdit={editable}
        onChange={onChange}
        planned={planned}
        onFeatures={onFeatures}
        showIn={showIn}
      />
      <AddedValues
        key={`columns-${stream.id}`}
        added={added}
        view={view}
        record={rows.shown}
        ownDraft={ownDraft}
        drafted={rows.drafted}
        canEdit={editable}
        onChange={onValue}
        notes={notes}
        files={{ kind: "schedule", savesAtOnce: false }}
      />
      <ScheduleCycles
        key={`cycles-${stream.id}`}
        rows={rows}
        day={day}
        canEdit={editable}
        onChange={onChange}
      />
      <Group gap="xs">
        <Button
          variant="default"
          onClick={() => {
            showScheduleIn("releases", stream.id);
          }}
        >
          Show its releases
        </Button>
        <Button
          variant="default"
          onClick={() => {
            showScheduleIn("cycles", stream.id);
          }}
        >
          Show its cycles
        </Button>
      </Group>
    </RecordPanel>
  );
}

export function SchedulesTable({
  streams: all,
  day,
  view: asked,
  onView,
  approves,
  saved,
  narrow,
  open: openId,
  onOpen,
  onClose,
  actions,
  decide,
  planned,
  onFeatures,
  showIn,
  showScheduleIn,
  columns,
  onValue,
  notes,
  under,
  reason,
}: {
  // Why the heading's New column is turned off, above the table.
  reason?: ReactNode;
  // The columns added to Schedules, and what those who may do to them.
  columns: AddedToTable;
  onValue: (stream: ReleaseStream, change: CellChange) => void;
  // Opens a schedule's note, which the page holds.
  notes: NoteOpening;
  // The panels stacked under the details while open, which the page holds: a note, a discussion.
  under: readonly SidePanel[];
  // Every schedule, with its drafts, whatever the view.
  streams: readonly ReleaseStream[];
  day: string;
  planned: PlannedFeatures | undefined;
  onFeatures: (at: FeaturesAt) => void;
  showIn: ShowIn;
  showScheduleIn: ShowScheduleIn;
  view: View;
  onView: ChangeView;
  approves: readonly DecidedKind[];
  saved: SavedViews;
  narrow: boolean;
  // The schedule whose details are open, if any.
  open: string | undefined;
  onOpen: (record: { id: string }) => void;
  onClose: (id: string) => void;
  actions: ScheduleActions;
  decide: (asking: Asking, selection: DraftSelection, all?: boolean) => void;
}) {
  const view = useSteadyValue(asked);
  const { show } = view;
  // Kept while the schedules and the view are the same, so drawing the page again draws no row.
  const { kept, choices, rows } = useMemo(() => {
    const { rows: kept, choices } = hiddenUnlessShown({
      rows: all,
      hidden: (stream) => !shownUnlessRetired(stream),
      choice: retiredChoice,
      label: "Show retired",
      records: "Retired schedules",
      view,
    });
    return { kept, choices, rows: streamRows(kept, view.show, day) };
  }, [all, view, day]);
  // A stream named in the address opens even while retired streams are hidden, such as from a
  // release's link on Features.
  const open =
    openId === undefined
      ? undefined
      : streamsShown(all, show).find(({ id }) => id === openId);
  const openRows = all
    .filter(({ id }) => id === open?.id)
    .map((stream) => scheduleRows(stream, show, day))
    .at(0);
  const { added } = columns;
  const table = useMade({
    make: ({ run, ...handlers }) =>
      streamTable({
        added,
        streams: kept,
        day,
        show: view.show,
        ...handlers,
        planned,
        // A record only drafted to be added is never removed or retired; its draft is discarded.
        menuItems: (row) =>
          !row.live &&
          !notYetLive(row.draft) &&
          actions.changeable({ ...row.stream, retired: false }) && (
            <RetireItem stream={row.stream} run={run} />
          ),
      }),
    handlers: { onOpen, run: actions.run },
    // What may be changed follows from whether schedules may be.
    from: [added, kept, day, planned, actions.canEditStreams, view.show],
  });
  const panels =
    open && openRows
      ? [
          {
            key: "stream",
            id: panelId,
            name: "the schedule's panel",
            node: (
              <StreamPanel
                key={open.id}
                stream={open}
                rows={openRows}
                day={day}
                actions={actions}
                narrow={narrow}
                onClose={() => {
                  onClose(open.id);
                }}
                planned={planned}
                onFeatures={onFeatures}
                showIn={showIn}
                showScheduleIn={showScheduleIn}
                added={added}
                view={view}
                onValue={(change) => {
                  onValue(open, change);
                }}
                notes={notes}
              />
            ),
          },
          ...under,
        ]
      : [];
  return (
    <ReleasesTabTable
      reason={reason}
      empty={all.length === 0}
      day={day}
      layerForm="schedules"
      onOpenMark={markOpener(
        "schedule",
        (id) => {
          onOpen({ id });
        },
        showIn,
      )}
      everyStream={all}
      timelineOf={(shown) =>
        inShownOrder(
          kept,
          shown.map(({ id }) => id),
        )
      }
      records={rows}
      table={table}
      fields={added.fields}
      order={added.order}
      lists={added.lists}
      linkedColumn={columns.linked}
      canEdit={false}
      canAdd={false}
      rowActions={false}
      canEditDrafts={actions.canEditStreams}
      approves={approves}
      canEditColumns={columns.canEdit}
      actions={{
        ...noRecordActions<StreamRow, never, undefined>(decide),
        ...ownDraftActions("release-stream", actions),
        ...columns.actions,
      }}
      view={view}
      onView={onView}
      selected={open?.id}
      closeSelected={onClose}
      panels={panels}
      viewChoices={choices}
      saved={saved}
    />
  );
}
