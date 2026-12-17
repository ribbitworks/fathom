// SPDX-License-Identifier: Apache-2.0

// The Releases page's Releases tab: the table of releases, with a timeline above it, the selected
// release's details beside it, and its note in a panel of its own.

import {
  type Asking,
  type DecidedKind,
  type PlanColumns,
  type Release,
  type ReleaseStream,
} from "@fathom/shared";
import { Anchor, Menu } from "@mantine/core";
import {
  type ReactNode,
  useEffect,
  useEffectEvent,
  useMemo,
  useRef,
} from "react";
import {
  type ActivityRow,
  activitiesShowOn,
  listingActivities,
  releaseTakesNoActivity,
} from "./activity-list.tsx";
import type { CellChange } from "./cell-kinds.tsx";
import { noteOf } from "./note-kind.tsx";
import type { DraftSelection } from "./drafts.ts";
import type { NoteContext, NoteOpening } from "./note-editing.tsx";
import {
  ColumnRows,
  RecordLink,
  RecordLinkList,
  RecordPanel,
  RecordSection,
} from "./record-details.tsx";
import { Row, ShowOnItem } from "./record-detail-row.tsx";
import { useRecordEditing } from "./record-editing.tsx";
import { noOthers, noRecordActions } from "./record-table.ts";
import { AddedValues } from "./release-added-values.tsx";
import type { AddedToTable } from "./releases-tab-table.tsx";
import { RecordKey } from "./record-key.tsx";
import type { ReleasePart } from "./release-dialogs.tsx";
import {
  releaseColour,
  releaseDetailColumns,
  type ReleaseDetailRows,
  releaseDetailRows,
  releaseNoteColumn,
  type ReleaseRow,
  releaseRows,
  releaseTable,
} from "./release-table.tsx";
import {
  inShownOrder,
  releaseRowFields,
  removeFromStream,
  saveReleaseNote,
  slotDraft,
} from "./releases.ts";
import { ReleasesTabTable } from "./releases-tab-table.tsx";
import { heldBack, markingDraft } from "./grid-drafts.ts";
import { listingFeatures } from "./release-features.tsx";
import {
  type FeaturesAt,
  ownDraftActions,
  type TabChanges,
  drawnAs,
  markOpener,
  type PlannedFeatures,
  type ShowIn,
} from "./release-tabs.ts";
import { releaseColumnKey } from "./feature-table.tsx";
import { cycleChoiceId, releaseGroupKey } from "./projects.ts";
import type { SidePanel } from "./side-panel.tsx";
import { DiscussionRow } from "./discussion-row.tsx";
import type { ChangeView } from "./table-view-changes.ts";
import type { SavedViews } from "./views-menu.tsx";
import type { View } from "./table-view.ts";
import { hiddenUnlessShown, namedChoice } from "./view-choices.ts";
import { useMade, useSteadyValue } from "./steady.ts";

const panelId = "release-panel";
export const releasePanelTitleId = "release-panel-title";

type ReleaseNote = NoteContext<ReleaseRow, never>;

// The values a release's details change, by their columns' keys, each with its own pencil.
const parts: ReadonlySet<string> = new Set<ReleasePart>([
  "name",
  "shipsOn",
  "cycles",
  "colour",
]);

const isPart = (key: string): key is ReleasePart => parts.has(key);

function ReleaseDetails({
  streams,
  rows: { shown, drafted, live },
  draft,
  canEdit,
  onChange,
  note,
  notes,
  planned,
  activities,
  onFeatures,
  showIn,
}: {
  // Every schedule, which a release's Schedule is chosen from.
  streams: readonly ReleaseStream[];
  planned: PlannedFeatures | undefined;
  activities: ReleaseActivities | undefined;
  onFeatures: (at: FeaturesAt) => void;
  showIn: ShowIn;
  rows: ReleaseDetailRows;
  // Marks the values as the view's rows mark them, so under Live only as the Live row does.
  draft: ReleaseRow["draft"];
  canEdit: boolean;
  onChange: (part: ReleasePart) => void;
  // What writing the release's note needs, which opens in a panel of its own that the page holds.
  note: ReleaseNote;
  notes: NoteOpening;
}) {
  const { closeStale, editingOf } = useRecordEditing<
    ReleaseRow,
    never,
    ReleaseNote
  >(notes);
  closeStale(note);
  return (
    <RecordSection id="release-details" title="Details">
      <ColumnRows
        columns={listingActivities(
          listingFeatures(
            drawnAs(
              releaseDetailColumns(
                streams,
                [shown, drafted, live],
                planned,
                activities?.activities,
              ),
              {
                cycles: ({ cycles, stream }) => (
                  <RecordLinkList
                    links={stream.cycles
                      .map(({ name, startsOn }) => ({
                        name,
                        id: cycleChoiceId(stream.id, startsOn),
                      }))
                      .filter(({ id }) => cycles.includes(id))
                      .map(({ id, name }) => ({
                        id,
                        name,
                        onShow: () => {
                          showIn("cycles", id);
                        },
                      }))}
                  />
                ),
                schedule: ({ stream }) => (
                  <RecordLink
                    name={stream.name}
                    onShow={() => {
                      showIn("schedules", stream.id);
                    }}
                  />
                ),
              },
            ),
            planned,
            {
              cyclesOf: ({ cycles }) => cycles,
              at: ({ stream, release }) => ({
                filter: {
                  key: releaseColumnKey,
                  value: releaseGroupKey(stream.id, release.id),
                },
                board: { stream: stream.id, from: release.firstCycle },
              }),
              onFeatures,
            },
          ),
          releaseActivityRow(activities),
        )}
        shown={shown}
        draft={draft}
        live={live}
        changeOf={(column) => {
          const { key } = column;
          return canEdit && isPart(key)
            ? () => {
                onChange(key);
              }
            : undefined;
        }}
      />
      <Row
        column={releaseNoteColumn}
        value={shown.note}
        changed={
          draft?.changed.includes(releaseNoteColumn.key) === true
            ? { draft }
            : undefined
        }
        editing={editingOf(note)(releaseNoteColumn)}
      />
      <DiscussionRow subject={{ kind: "release", id: shown.release.id }} />
    </RecordSection>
  );
}

// The selected release, beside the table.
function ReleasePanel({
  streams,
  release,
  rows,
  canEdit,
  narrow,
  onChange,
  note,
  notes,
  onClose,
  planned,
  activities,
  onFeatures,
  showIn,
  added,
  view,
  onValue,
}: {
  // The columns added to Releases, the view the table shows them in, and changing a value in one.
  added: PlanColumns;
  view: Pick<View, "show" | "units" | "places">;
  onValue: (change: CellChange) => void;
  streams: readonly ReleaseStream[];
  release: Release;
  rows: ReleaseDetailRows;
  planned: PlannedFeatures | undefined;
  activities: ReleaseActivities | undefined;
  onFeatures: (at: FeaturesAt) => void;
  showIn: ShowIn;
  canEdit: boolean;
  narrow: boolean;
  onChange: (part: ReleasePart) => void;
  note: ReleaseNote;
  notes: NoteOpening;
  onClose: () => void;
}) {
  const ownDraft = markingDraft(rows.drafted.draft, view.show);
  return (
    <RecordPanel
      id={panelId}
      titleId={releasePanelTitleId}
      recordId={release.id}
      title={rows.shown.name}
      colour={releaseColour(rows.shown)}
      subtitle={
        <RecordKey record={{ kind: "release", keyNumber: release.keyNumber }} />
      }
      narrow={narrow}
      draft={slotDraft(
        release.draft,
        new Set([...releaseRowFields, ...added.fields.map(({ id }) => id)]),
      )}
      nameDraft={release.draft}
      onClose={onClose}
    >
      <ReleaseDetails
        key={release.id}
        streams={streams}
        rows={rows}
        draft={ownDraft}
        canEdit={canEdit}
        onChange={onChange}
        note={note}
        notes={notes}
        planned={planned}
        activities={activities}
        onFeatures={onFeatures}
        showIn={showIn}
      />
      <AddedValues
        key={`${release.id} columns`}
        added={added}
        view={view}
        record={rows.shown}
        ownDraft={ownDraft}
        drafted={rows.drafted}
        canEdit={canEdit}
        onChange={onValue}
        notes={notes}
        files={{ kind: "release", savesAtOnce: false }}
      />
    </RecordPanel>
  );
}

export function ReleasesTable({
  streams,
  day,
  view: asked,
  onView,
  approves,
  saved,
  canEdit,
  narrow,
  open,
  onOpen,
  onClose,
  planned,
  activities,
  onFeatures,
  showIn,
  notes,
  under,
  addingPanel,
  onChange,
  run,
  discard,
  decide,
  reason,
  onMakeSchedule,
  columns,
  onValue,
}: {
  // The columns added to Releases, and what those who may do to them.
  columns: AddedToTable;
  onValue: (
    stream: ReleaseStream,
    release: Release,
    change: CellChange,
  ) => void;
  // Every schedule, with its drafts, whatever the view.
  streams: readonly ReleaseStream[];
  day: string;
  view: View;
  onView: ChangeView;
  approves: readonly DecidedKind[];
  saved: SavedViews;
  // Whether the user may change releases in the Draft view shown.
  canEdit: boolean;
  narrow: boolean;
  // The release whose details are open, if any.
  open: string | undefined;
  // Opens a release's details, then does what was asked with them, unless they cannot open now.
  onOpen: (id: string, opened?: () => void) => void;
  // Closes the release's details, given its ID.
  onClose: (id: string) => void;
  planned: PlannedFeatures | undefined;
  // A role's activities, for one that sees them.
  activities?: ReleaseActivities | undefined;
  onFeatures: (at: FeaturesAt) => void;
  showIn: ShowIn;
  // Opens a release's note, which the page holds.
  notes: NoteOpening;
  // The panels stacked under the details while open, which the page holds: a note, a discussion.
  under: readonly SidePanel[];
  // New activity, stacked under the release's details, while one is being added.
  addingPanel?: SidePanel | undefined;
  onChange: (
    stream: ReleaseStream,
    release: Release,
    part: ReleasePart,
  ) => void;
  run: TabChanges["run"];
  discard: TabChanges["discard"];
  decide: (asking: Asking, selection: DraftSelection, all?: boolean) => void;
  // Why New release or New column is turned off, drawn above the table, since the heading stays one
  // line.
  reason?: ReactNode;
  onMakeSchedule?: (() => void) | undefined;
}) {
  const view = useSteadyValue(asked);
  const { show } = view;
  // Kept while the schedules and the view are the same, so drawing the page again draws no row.
  const { everyRow, rows, choices } = useMemo(() => {
    const everyRow = releaseRows(streams, view.show, day);
    return {
      everyRow,
      ...hiddenUnlessShown({
        rows: everyRow,
        hidden: ({ status }) => status !== "",
        choice: namedChoice("shipped"),
        label: "Show shipped",
        records: "Shipped releases",
        view,
      }),
    };
  }, [streams, view, day]);
  const changeable = (stream: ReleaseStream, release: Release) =>
    canEdit && !heldBack(release) && !stream.retired;
  // What writing a release's note needs: its note as shown, and, for those who may change the
  // release, saving it as a draft.
  const noteContextOf = (
    stream: ReleaseStream,
    release: Release,
    shown: string,
  ): ReleaseNote => ({
    id: release.id,
    name: release.name,
    kind: "",
    values: { [releaseNoteColumn.key]: shown },
    save: changeable(stream, release)
      ? (_change, _column, value) => {
          const note = noteOf(value);
          run(
            () => saveReleaseNote(stream.id, release.id, note),
            note === ""
              ? `Drafted removing the note on ${release.name}.`
              : `Drafted the note on ${release.name}.`,
          );
        }
      : undefined,
    others: noOthers,
    recordProblem: () => undefined,
  });
  // A note asked for from a row's menu, opened once its release's details are.
  const noteAsked = useRef<string>(undefined);
  const addNote = (row: ReleaseRow) => {
    if (open === row.id) {
      notes.start(
        noteContextOf(row.stream, row.release, ""),
        releaseNoteColumn,
      );
    } else {
      onOpen(row.id, () => {
        noteAsked.current = row.id;
      });
    }
  };
  const { added } = columns;
  const table = useMade({
    make: ({ onOpen, addNote, showAll }) =>
      releaseTable({
        added,
        streams,
        day,
        planned,
        activities: activities?.activities,
        changeable: (row) => !row.live && changeable(row.stream, row.release),
        onOpen,
        menuItems: (row) => {
          const addsNote =
            !row.live &&
            changeable(row.stream, row.release) &&
            row.release.note === null;
          const activityRow = releaseActivityRow(activities);
          const showOn =
            activityRow &&
            showAll &&
            activitiesShowOn({ ...activityRow, of: { showAll } }, row);
          return (
            (addsNote || showOn !== undefined) && (
              <>
                {addsNote && (
                  <Menu.Item
                    onClick={() => {
                      addNote(row);
                    }}
                  >
                    Add note…
                  </Menu.Item>
                )}
                <ShowOnItem showOn={showOn} />
              </>
            )
          );
        },
      }),
    handlers: {
      onOpen: (release: Release) => {
        onOpen(release.id);
      },
      addNote,
      showAll: activities?.of.showAll,
    },
    from: [added, streams, day, planned, activities?.activities, canEdit],
  });
  const gridActions = {
    ...noRecordActions<ReleaseRow, never, undefined>(decide),
    remove: (row: ReleaseRow) => {
      run(
        () => removeFromStream(row.stream.id, "releases", row.id),
        `Drafted removing ${row.name}.`,
      );
    },
    ...ownDraftActions("release", { run, discard }),
    ...columns.actions,
  };

  // A release named in the address opens even while shipped releases are hidden.
  const holding =
    open === undefined
      ? undefined
      : streams.find(({ releases }) => releases.some(({ id }) => id === open));
  const detail =
    holding === undefined
      ? undefined
      : releaseDetailRows(holding, open, show, day);
  const opened =
    holding === undefined || detail === undefined
      ? undefined
      : { stream: holding, release: detail.drafted.release, detail };
  const startAskedNote = useEffectEvent(() => {
    if (opened === undefined || noteAsked.current !== opened.release.id) {
      return;
    }
    noteAsked.current = undefined;
    notes.start(
      noteContextOf(opened.stream, opened.release, opened.detail.shown.note),
      releaseNoteColumn,
    );
  });
  useEffect(() => {
    startAskedNote();
  }, [opened?.release.id]);
  const panels =
    opened === undefined
      ? []
      : [
          {
            key: "release",
            id: panelId,
            name: "the release's panel",
            node: (
              <ReleasePanel
                key={opened.release.id}
                streams={streams}
                release={opened.release}
                rows={opened.detail}
                canEdit={changeable(opened.stream, opened.release)}
                narrow={narrow}
                onChange={(part) => {
                  onChange(opened.stream, opened.release, part);
                }}
                note={noteContextOf(
                  opened.stream,
                  opened.release,
                  opened.detail.shown.note,
                )}
                notes={notes}
                onClose={() => {
                  onClose(opened.release.id);
                }}
                planned={planned}
                activities={activities}
                onFeatures={onFeatures}
                showIn={showIn}
                added={added}
                view={view}
                onValue={(change) => {
                  onValue(opened.stream, opened.release, change);
                }}
              />
            ),
          },
          ...(addingPanel === undefined ? [] : [addingPanel]),
          ...under,
        ];

  return (
    <ReleasesTabTable
      empty={everyRow.length === 0}
      reason={reason}
      noneBelow={
        onMakeSchedule && (
          <Anchor
            component="button"
            type="button"
            fz="sm"
            onClick={onMakeSchedule}
          >
            Make a schedule first
          </Anchor>
        )
      }
      day={day}
      layerForm="releases"
      onOpenMark={markOpener(
        "release",
        (id) => {
          onOpen(id);
        },
        showIn,
      )}
      everyStream={streams}
      timelineOf={(shown) => {
        const listed = new Set(shown.map(({ id }) => id));
        // Each schedule holding a release the table shows, with only those releases.
        return inShownOrder(
          streams,
          shown.map(({ stream }) => stream.id),
        ).map((stream) => ({
          ...stream,
          releases: stream.releases.filter(({ id }) => listed.has(id)),
        }));
      }}
      records={rows}
      table={table}
      fields={added.fields}
      order={added.order}
      lists={added.lists}
      linkedColumn={columns.linked}
      canEdit={canEdit}
      canAdd={false}
      canEditDrafts={canEdit}
      approves={approves}
      canEditColumns={columns.canEdit}
      actions={gridActions}
      view={view}
      onView={onView}
      selected={open}
      closeSelected={onClose}
      panels={panels}
      viewChoices={choices}
      saved={saved}
    />
  );
}

// A role's activities on Releases, for one that sees them.
export type ReleaseActivities = Omit<
  ActivityRow<ReleaseRow>,
  "owner" | "idOf" | "takesNoActivity"
>;

const releaseActivityRow = (
  activities: ReleaseActivities | undefined,
): ActivityRow<ReleaseRow> | undefined =>
  activities === undefined
    ? undefined
    : {
        ...activities,
        owner: "releaseId",
        idOf: ({ releaseId }) => releaseId,
        takesNoActivity: ({ release, stream }) =>
          releaseTakesNoActivity(release, stream),
      };
