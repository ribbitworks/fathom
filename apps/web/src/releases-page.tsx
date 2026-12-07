// SPDX-License-Identifier: Apache-2.0

// The Releases page, with its Releases, Cycles and Schedules tabs: a table, a timeline and saved
// views for each, a record's details beside it, and changes to releases, cycles and schedules.

import { addedColumnsRefusal, editsColumnsOf } from "@fathom/shared";
import type {
  Asking,
  DecidedKind,
  ClassAccess,
  Permission,
  PlanColumns,
  ReleaseStream,
  ReleaseStreams,
  ViewTable,
} from "@fathom/shared";
import { Alert, Button, Group, Loader, Modal, Stack } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type MouseEvent, type ReactNode, useMemo, useState } from "react";
import { z } from "zod";
import { describeProblem } from "./api.ts";
import {
  columnDraftActions,
  ColumnModal,
  columnRemover,
  useColumnDialog,
} from "./column-editing.tsx";
import { tablePlace } from "./column-places.ts";
import { DecisionModal } from "./decision-dialog.tsx";
import { dialogFormModal } from "./dialog-form.tsx";
import { useEffortConversions } from "./effort.ts";
import { listsQuery } from "./lists.ts";
import type { LinkedColumn } from "./record-table.ts";
import type { AddedToTable } from "./releases-tab-table.tsx";
import { useSaving } from "./saving.ts";
import { changesOf, PageChanges } from "./saves-settled.ts";
import { type DraftSelection } from "./drafts.ts";
import { type Decision, decisionFor } from "./draft-decisions.ts";
import { changeMade, notifyFailure, notifySuccess } from "./notices.tsx";
import { HeadingTabPanel, HeadingTabs, PageHeader } from "./page-header.tsx";
import { tablePageClasses } from "./page-styles.ts";
import {
  CycleLengthDialog,
  PatternDialog,
  ReleaseDialog,
  StreamDialog,
} from "./release-dialogs.tsx";
import {
  type ReleaseActivities,
  releasePanelTitleId,
  ReleasesTable,
} from "./release-tab.tsx";
import {
  type ActivitiesOf,
  editsFeatureKinds,
  leavingFor,
  addingActivity,
} from "./activity-list.tsx";
import { recordsAsShown } from "./live-records.ts";
import { EndsDialog } from "./schedule-end-dialog.tsx";
import { useDiscardQuestion, useEscapeLeaves } from "./discard-question.tsx";
import { useActivityAdding } from "./activity-adding.tsx";
import { leavingForms, useNoteEditing } from "./note-editing.tsx";
import { useDiscussionOpening } from "./discussion-opening.tsx";
import { DiscussionProvider } from "./discussion-row.tsx";
import {
  columnsWithReleases,
  saveReleaseValues,
  saveScheduleValues,
  type StreamColumnTable,
  withScheduleValues,
  withStreamColumns,
  withReleaseValues,
  draftsById,
  recordNodes,
  releaseStreamsQuery,
  type SavedStream,
} from "./releases.ts";
import { focusWhereOpened } from "./details-focus.ts";
import { useNarrow } from "./side-panel.tsx";
import { unpublishedQuery } from "./unpublished.tsx";
import { today } from "./today.ts";
import type { ChangeView } from "./table-view-changes.ts";
import { useSavedViews } from "./saved-views.tsx";
import type { View } from "./table-view.ts";
import {
  type ScheduleActions,
  schedulePanelTitleId,
  SchedulesTable,
} from "./schedule-tab.tsx";
import { CyclesTable } from "./cycle-tab.tsx";
import { livePlanRecords } from "./plan-table.tsx";
import { allPlanColumns, planNodes, projectPlanQuery } from "./projects.ts";
import {
  type FeaturesAt,
  type PlannedFeatures,
  plannedFeatures,
  type ShowIn,
} from "./release-tabs.ts";
import {
  newReleaseReason,
  offersFirstSchedule,
  takesReleases,
} from "./release-adding.ts";
import { focusSoon } from "./focus.ts";
import { TableReasonLine, useTurnedOff } from "./turned-off.tsx";
import { NewButtons } from "./release-new-buttons.tsx";
import {
  dialogFor,
  dialogTitle,
  type ReleasesDialog,
} from "./releases-dialogs.ts";

const tabsId = "releases-tabs";
const newScheduleId = "releases-new-schedule";
const newColumnId = "releases-new-column";
// Showing a release's activities on Activities, and where one of them opens.
export interface ReleaseActivitiesOf extends Pick<ActivitiesOf, "showAll"> {
  open: (id: string) => void;
}

export const releasesTabSchema = z.enum(["releases", "cycles", "schedules"]);

export type ReleasesTab = z.infer<typeof releasesTabSchema>;

const releasesTabs = [
  { value: "releases", label: "Releases" },
  { value: "cycles", label: "Cycles" },
  { value: "schedules", label: "Schedules" },
] as const satisfies readonly { value: ReleasesTab; label: string }[];

// The table each tab keeps its saved views in.
export const releasesTabTables = {
  releases: "releases",
  cycles: "cycles",
  schedules: "release-streams",
} as const satisfies Record<ReleasesTab, ViewTable>;

export function ReleasesPage({
  tab,
  onTab,
  open: openId,
  onOpen,
  onFeatures,
  activitiesOf,
  editsFeatureTeams = false,
  approves,
  permissions = [],
  access,
  linkedColumn,
  view,
  onView,
  applied,
  onApply,
  canShareViews,
}: {
  // The role's permissions, which decide the lists and classes a column may use.
  permissions?: readonly Permission[];
  // What the role sees, which decides the discussions it reads.
  access: ClassAccess;
  // A column a link opens the menu of, if any.
  linkedColumn?: LinkedColumn | undefined;
  tab: ReleasesTab;
  // Changes the tab, with a record's details open on it, or its rows filtered to a schedule, if
  // one is named.
  onTab: (tab: ReleasesTab, at?: { open?: string; schedule?: string }) => void;
  // The record of the tab open in the side panel, if any.
  open?: string | undefined;
  onOpen: (id: string | undefined) => void;
  onFeatures: (at: FeaturesAt) => void;
  // Set for a role that sees activities.
  activitiesOf?: ReleaseActivitiesOf | undefined;
  // Whether the user may set an activity's feature team.
  editsFeatureTeams?: boolean;
  // The kinds of draft the user's role approves and rejects.
  approves: readonly DecidedKind[];
  view: View;
  onView: ChangeView;
  // The saved view the view started from, as the address names it.
  applied: string | undefined;
  onApply: (view: View, id: string, replace?: boolean) => void;
  canShareViews: boolean;
}) {
  const { show } = view;
  const queryClient = useQueryClient();
  const query = useQuery(releaseStreamsQuery);
  const releasesRead = query.data?.releaseColumns;
  const schedulesRead = query.data?.scheduleColumns;
  const effort = useEffortConversions(
    releasesRead &&
      schedulesRead && [...releasesRead.fields, ...schedulesRead.fields],
  );
  const { conversions } = effort;
  // Kept the same while none of them changes, so the tables' rows aren't drawn again.
  const withConversions = useMemo(
    () =>
      releasesRead === undefined || schedulesRead === undefined
        ? undefined
        : {
            releases: { ...releasesRead, conversions },
            schedules: { ...schedulesRead, conversions },
          },
    [releasesRead, schedulesRead, conversions],
  );
  // Drafts of features move with cycles; those who see only configuration are sent none.
  const plan = useQuery(projectPlanQuery);
  const planned: PlannedFeatures | undefined = useMemo(
    () =>
      plan.data === undefined ? undefined : plannedFeatures(plan.data.features),
    [plan.data],
  );
  const narrow = useNarrow();
  const [dialog, setDialog] = useState<ReleasesDialog>();
  const [busy, setBusy] = useState(false);
  const closeDialog = () => {
    setDialog(undefined);
  };
  const onEscape = useEscapeLeaves({
    leave: closeDialog,
    busy,
    opened: dialog !== undefined,
  });
  const [decision, setDecision] = useState<Decision>();
  const [deciding, setDeciding] = useState(false);
  const showDecision = (shown: Decision) => {
    setDecision(shown);
    setDeciding(true);
  };
  // A release's note, written in a panel of its own beside its details, which closes once the
  // release is no longer shown; anything that would close it while it is changed asks first.
  const notes = useNoteEditing(
    tab === "schedules" ? schedulePanelTitleId : releasePanelTitleId,
  );
  const discussion = useDiscussionOpening(
    access,
    tab === "schedules" ? schedulePanelTitleId : releasePanelTitleId,
  );
  const under = [notes.note(openId), discussion.panel(openId)].filter(
    (panel) => panel !== undefined,
  );
  const question = useDiscardQuestion();
  const addsActivities =
    activitiesOf !== undefined &&
    plan.data !== undefined &&
    editsFeatureKinds(plan.data.canEditFeatures, show);
  const adding = useActivityAdding({
    plan: plan.data,
    streams: query.data?.streams ?? [],
    canAdd: addsActivities,
    blocked: dialog !== undefined || deciding || question.asking,
    units: view.units,
    onDecision: showDecision,
  });
  // Anything that would close a form asks first, while it holds something.
  const leave = (go: () => void) => {
    leavingForms([adding, discussion.leaving], notes, question.ask, go);
  };
  const columnDialog = useColumnDialog();
  // The tab's table, where it takes added columns.
  const columnTable = tab === "cycles" ? undefined : tab;
  // The table the column dialog was opened for, which going to another tab doesn't change.
  const [dialogTable, setDialogTable] = useState<StreamColumnTable>("releases");
  // Every list a new column could draw on; the columns are sent only those they already do.
  const editsColumns =
    columnTable !== undefined && editsColumnsOf(permissions, columnTable);
  const listsToOffer = useQuery({ ...listsQuery, enabled: editsColumns });
  const blocked =
    dialog !== undefined || deciding || question.asking || columnDialog.opened;
  const views = useSavedViews({
    // The tab is always one of the fixed tabs.
    // eslint-disable-next-line security/detect-object-injection
    table: releasesTabTables[tab],
    within: releaseStreamsQuery.queryKey,
    view,
    applied,
    onApply,
    canShare: canShareViews,
    blocked,
  });
  const changes = useSaving<ReleaseStreams>({
    queryKey: releaseStreamsQuery.queryKey,
    removed: "Someone else has removed this. The releases have been refreshed.",
    blocked: blocked || views.opened,
  });
  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: releaseStreamsQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: unpublishedQuery.queryKey }),
      queryClient.invalidateQueries({ queryKey: ["changes"] }),
    ]);
  };
  const showIn: ShowIn = (next, record) => {
    leave(() => {
      onTab(next, { open: record });
    });
  };
  const showScheduleIn = (next: ReleasesTab, schedule: string) => {
    leave(() => {
      onTab(next, { schedule });
    });
  };
  const showFeatures = (at: FeaturesAt) => {
    leave(() => {
      onFeatures(at);
    });
  };
  const shownActivities = useMemo(
    () =>
      plan.data && recordsAsShown(show, plan.data.activities, livePlanRecords),
    [plan.data, show],
  );
  const activities: ReleaseActivities | undefined =
    activitiesOf === undefined || shownActivities === undefined
      ? undefined
      : {
          activities: shownActivities,
          of: leavingFor(
            {
              ...activitiesOf,
              add: addingActivity(adding.addActivity, "releaseId"),
            },
            leave,
          ),
          onShow: (id) => {
            leave(() => {
              activitiesOf.open(id);
            });
          },
          // Offered once New activity can open, its fields' choices read.
          mayAdd: addsActivities && adding.ready,
        };
  const openRecord = (record: { id: string }) => {
    leave(() => {
      onOpen(record.id);
    });
  };
  const closePanel = (id: string) => {
    leave(() => {
      focusWhereOpened(id, "name");
      onOpen(undefined);
    });
  };

  const newRelease = useTurnedOff(
    newReleaseReason(query.data?.streams ?? []),
    TableReasonLine,
  );
  const columnsFull = useTurnedOff(
    editsColumns
      ? addedColumnsRefusal(
          columnTable,
          (columnTable === "releases" ? releasesRead : schedulesRead)?.fields
            .length ?? 0,
        )
      : undefined,
    TableReasonLine,
  );

  if (query.isPending || effort.loading) {
    return <Loader role="status" aria-label="Loading" />;
  }
  if (
    query.isError ||
    withConversions === undefined ||
    listsToOffer.isError ||
    effort.failed
  ) {
    return (
      <Alert color="red" role="alert">
        <Group justify="space-between">
          Fathom could not load the schedules.
          <Button
            variant="light"
            color="red"
            size="xs"
            onClick={() => {
              void query.refetch();
              if (editsColumns) void listsToOffer.refetch();
              effort.retry();
            }}
          >
            Try again
          </Button>
        </Group>
      </Alert>
    );
  }

  const { streams: all, canEditStreams, canEditReleases } = query.data;
  const { releases: releaseColumns, schedules: scheduleColumns } =
    withConversions;
  const day = today();
  const drafts = draftsById(all);
  const nodes = [
    ...recordNodes(all),
    ...(plan.data === undefined ? [] : planNodes(plan.data, all)),
  ];
  // A record may hold a value in a column only drafted to be added, decided with it.
  const added = [
    ...columnsWithReleases(query.data).map(({ columns }) => columns),
    ...(plan.data === undefined ? [] : [allPlanColumns(plan.data)]),
  ];
  const decide = (asking: Asking, selection: DraftSelection, all?: boolean) => {
    showDecision(
      decisionFor(
        asking,
        selection,
        approves,
        added.flatMap(({ lists }) => lists),
        { fields: added.flatMap(({ fields }) => fields), records: nodes },
        all,
      ),
    );
  };
  const actions: ScheduleActions = {
    draftOf: (id) => drafts.get(id),
    canEditStreams: canEditStreams && show !== "live",
    changeable: (stream) =>
      actions.canEditStreams &&
      stream.draft?.action !== "deleted" &&
      !stream.retired,
    onChange: (stream, change) => {
      // With the rejected patterns Drafts applied leaves out, since the server counts their days.
      const patterns = all
        .filter(({ id }) => id === stream.id)
        .flatMap((whole) => whole.patterns);
      setDialog(dialogFor({ ...stream, patterns }, change));
    },
    run: (work, done) => {
      work()
        .then(async () => {
          changeMade();
          notifySuccess(done);
          await refresh();
        })
        .catch((error: unknown) => {
          notifyFailure(
            describeProblem(
              error,
              "Fathom could not make this change. Try again in a moment.",
            ),
          );
        });
    },
  };
  // Closes the dialog once its change is saved, saying so, and opens what it added, if anything.
  const saved =
    (message: string, added?: (stream: ReleaseStream) => { id: string }[]) =>
    ({ stream }: SavedStream) => {
      changeMade();
      setDialog(undefined);
      notifySuccess(message);
      for (const record of added?.(stream) ?? []) openRecord(record);
      void refresh();
    };
  // The releases a saved schedule holds that were not there before.
  const known = new Set(
    all.flatMap(({ releases }) => releases.map(({ id }) => id)),
  );
  const newReleases = (stream: ReleaseStream) =>
    stream.releases.filter(({ id }) => !known.has(id));
  const savingProps = {
    onCancel: () => {
      setDialog(undefined);
    },
    onBusy: setBusy,
  };

  // Clicking the page outside the panel, the table's rows, and any control closes the panel, as on
  // the Lists page. Menus and dialogs are drawn outside the page, so clicks in them do not count.
  const onPageClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement;
    if (
      openId !== undefined &&
      event.currentTarget.contains(target) &&
      !target.closest("tr, [data-side-panel], section, button, a, input")
    ) {
      closePanel(openId);
    }
  };

  const addedTo = {
    releases: releaseColumns,
    schedules: scheduleColumns,
  } as const satisfies Record<StreamColumnTable, PlanColumns>;
  const columnsOn = (table: StreamColumnTable): AddedToTable => ({
    // The table is always one of the two with added columns.
    // eslint-disable-next-line security/detect-object-injection
    added: addedTo[table],
    canEdit: editsColumns,
    actions: {
      ...columnDraftActions(table, changes),
      editColumn: (field) => {
        setDialogTable(table);
        columnDialog.open({ kind: "edit", field });
      },
      removeColumn: columnRemover(
        tablePlace(table),
        changes,
        withStreamColumns(table),
      ),
    },
    linked: linkedColumn,
  });
  const takers = all.filter(takesReleases);
  // Nothing is made under Live only, where it would not show.
  const addsReleases = canEditReleases && show !== "live";
  const tables: Record<ReleasesTab, () => ReactNode> = {
    releases: () => (
      <ReleasesTable
        streams={all}
        columns={columnsOn("releases")}
        onValue={(stream, release, change) => {
          changes.save({
            next: (data) => withReleaseValues(data, release.id, change),
            save: async () =>
              (await saveReleaseValues(stream.id, release.id, change))
                .changeSetId,
            // The server can't undo a change to a release yet, so none is offered.
            failure: `Fathom could not change ${release.name}.`,
          });
        }}
        day={day}
        view={view}
        onView={onView}
        approves={approves}
        saved={views.saved}
        canEdit={canEditReleases && show !== "live"}
        narrow={narrow}
        open={openId}
        onOpen={(id, opened) => {
          leave(() => {
            onOpen(id);
            opened?.();
          });
        }}
        onClose={closePanel}
        planned={planned}
        activities={activities}
        onFeatures={showFeatures}
        showIn={showIn}
        notes={notes}
        under={under}
        addingPanel={adding.panel({
          featureEdits: { editsFeatureTeams },
          narrow,
          notes,
          ask: question.ask,
        })}
        onChange={(stream, release, part) => {
          setDialog({ kind: "release", stream, release, part });
        }}
        run={actions.run}
        decide={decide}
        reason={
          <>
            {addsReleases && newRelease.line}
            {columnsFull.line}
          </>
        }
        onMakeSchedule={
          offersFirstSchedule(all, canEditStreams, show)
            ? () => {
                leave(() => {
                  onTab("schedules");
                  focusSoon(newScheduleId);
                });
              }
            : undefined
        }
      />
    ),
    cycles: () => (
      <CyclesTable
        streams={all}
        day={day}
        view={view}
        onView={onView}
        approves={approves}
        saved={views.saved}
        narrow={narrow}
        open={openId}
        onOpen={openRecord}
        onClose={closePanel}
        actions={actions}
        decide={decide}
        planned={planned}
        onFeatures={showFeatures}
        showIn={showIn}
        canEditReleases={canEditReleases && show !== "live"}
      />
    ),
    schedules: () => (
      <SchedulesTable
        reason={columnsFull.line}
        streams={all}
        columns={columnsOn("schedules")}
        onValue={(stream, change) => {
          changes.save({
            next: (data) => withScheduleValues(data, stream.id, change),
            save: async () =>
              (await saveScheduleValues(stream.id, change)).changeSetId,
            failure: `Fathom could not change ${stream.name}.`,
          });
        }}
        notes={notes}
        under={under}
        day={day}
        view={view}
        onView={onView}
        approves={approves}
        saved={views.saved}
        narrow={narrow}
        open={openId}
        onOpen={openRecord}
        onClose={closePanel}
        actions={actions}
        decide={decide}
        planned={planned}
        onFeatures={showFeatures}
        showIn={showIn}
        showScheduleIn={showScheduleIn}
      />
    ),
  };

  return (
    <DiscussionProvider value={discussion.opening}>
      <PageChanges value={changesOf(releaseStreamsQuery.queryKey)}>
        <Stack
          gap="md"
          className={tablePageClasses.tablePage}
          onClick={onPageClick}
        >
          <PageHeader
            title="Releases"
            tabs={
              <HeadingTabs
                id={tabsId}
                label="Releases tables"
                tabs={releasesTabs}
                tab={tab}
                onTab={(next) => {
                  leave(() => {
                    onTab(next);
                  });
                }}
              />
            }
            action={
              <NewButtons
                tab={tab}
                addsReleases={addsReleases}
                addsSchedules={canEditStreams && show !== "live"}
                permissions={permissions}
                uses={{
                  column: {
                    id: newColumnId,
                    ...columnsFull.control,
                    disabled:
                      !listsToOffer.isSuccess || columnsFull.control.disabled,
                    onClick: () => {
                      // The button shows only where the tab's table takes columns.
                      setDialogTable(columnTable as StreamColumnTable);
                      columnDialog.open({ kind: "new" });
                    },
                  },
                  release: {
                    ...newRelease.control,
                    onClick: () => {
                      setDialog({ kind: "new-release" });
                    },
                  },
                  schedule: {
                    id: newScheduleId,
                    disabled: false,
                    onClick: () => {
                      setDialog({ kind: "stream" });
                    },
                  },
                }}
              />
            }
            // Each tab's button as the role sees it on any view.
            tabActions={releasesTabs.map(({ value }) => (
              <NewButtons
                key={value}
                tab={value}
                addsReleases={canEditReleases}
                addsSchedules={canEditStreams}
                permissions={permissions}
              />
            ))}
          />
          <HeadingTabPanel id={tabsId} tab={tab}>
            {/* The tab is always one of the fixed tabs. */}
            {/* eslint-disable-next-line security/detect-object-injection */}
            {tables[tab]()}
          </HeadingTabPanel>
          <ColumnModal<ReleaseStreams>
            state={columnDialog}
            place={tablePlace(dialogTable)}
            // The table is always one of the two with added columns.
            // eslint-disable-next-line security/detect-object-injection
            fields={addedTo[dialogTable].fields}
            // eslint-disable-next-line security/detect-object-injection
            lists={listsToOffer.data ?? addedTo[dialogTable].lists}
            saving={changes}
            permissions={permissions}
            withColumns={withStreamColumns(dialogTable)}
            newColumnButton={newColumnId}
          />
          {views.dialogs}
          {question.dialog}
          <Modal
            opened={dialog !== undefined}
            onClose={closeDialog}
            classNames={dialogFormModal}
            // Heard here, after a list or a link's form open in the dialog, which Esc closes first.
            closeOnEscape={false}
            onKeyDown={onEscape}
            closeOnClickOutside={!busy}
            withCloseButton={!busy}
            title={dialog === undefined ? "" : dialogTitle(dialog)}
          >
            {dialog?.kind === "stream" && (
              <StreamDialog
                {...(dialog.stream === undefined
                  ? { added: scheduleColumns }
                  : {})}
                stream={dialog.stream}
                streams={all}
                onSaved={
                  dialog.stream === undefined
                    ? saved("Drafted the new schedule.", (stream) => [stream])
                    : saved("Drafted the new name.")
                }
                {...savingProps}
              />
            )}
            {dialog?.kind === "pattern" && (
              <PatternDialog
                stream={dialog.stream}
                from={dialog.from}
                onSaved={saved(
                  dialog.stream.patterns.length === 0
                    ? "Drafted the cycles."
                    : "Drafted the change to the cycles.",
                )}
                {...savingProps}
              />
            )}
            {dialog?.kind === "ends" && (
              <EndsDialog
                stream={dialog.stream}
                onSaved={saved("Drafted the change to the cycles.")}
                {...savingProps}
              />
            )}
            {dialog?.kind === "cycle-length" && (
              <CycleLengthDialog
                stream={dialog.stream}
                cycle={dialog.cycle}
                onSaved={saved("Drafted the new length.")}
                {...savingProps}
              />
            )}
            {dialog?.kind === "new-release" && (
              <ReleaseDialog
                added={releaseColumns}
                streams={takers}
                onSaved={saved("Drafted the new release.", newReleases)}
                {...savingProps}
              />
            )}
            {dialog?.kind === "release" && (
              <ReleaseDialog
                stream={dialog.stream}
                release={dialog.release}
                part={dialog.part}
                onSaved={saved("Drafted the change to the release.")}
                {...savingProps}
              />
            )}
          </Modal>
          <DecisionModal
            decision={decision}
            opened={deciding}
            onClose={() => {
              setDeciding(false);
            }}
            onDone={() => {
              setDeciding(false);
              void refresh();
            }}
          />
        </Stack>
      </PageChanges>
    </DiscussionProvider>
  );
}
