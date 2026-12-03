// SPDX-License-Identifier: Apache-2.0

// The plan's records, each a table edited like People's: the Projects page, with a tab each for
// projects, proposals, customers and milestones, the Features page, as a table or a board, and the
// Activities page.

import type {
  Customer,
  Milestone,
  PlanTable,
  Project,
  ProjectPlan,
  ReleaseStream,
} from "@fathom/shared";
import { cardPartSchema } from "@fathom/shared";
import { Loader, Stack } from "@mantine/core";
import { useIsMutating, useQuery } from "@tanstack/react-query";
import { useEffortConversions } from "./effort.ts";
import { FeatureBoard } from "./feature-board-view.tsx";
import { useTimelineSwitch } from "./timeline-switch.tsx";
import { focusCard } from "./feature-card.tsx";
import { boardFeatures, boardParts } from "./feature-board.ts";
import { today } from "./today.ts";
import { TableTips } from "./table-tips.tsx";
import {
  Fragment,
  type ReactElement,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { z } from "zod";
import {
  columnDraftActions,
  columnRemover,
  ColumnModal,
  useColumnDialog,
} from "./column-editing.tsx";
import { DecisionModal } from "./decision-dialog.tsx";
import { type Decision } from "./draft-decisions.ts";
import { listsQuery } from "./lists.ts";
import { LoadProblem } from "./load-problem.tsx";
import { HeadingTabPanel } from "./page-header.tsx";
import classes from "./pages.module.css";
import { livePlanRecords, type PlanChange, wordsOf } from "./plan-table.tsx";
import { PlanGrid } from "./project-grids.tsx";
import { MadeGrid, type MakingTable } from "./made-grid.tsx";
import { usePlanShown } from "./plan-page-shown.ts";
import {
  makingActivities,
  makingCustomers,
  makingFeatures,
  makingMilestones,
  makingProjects,
  makingProposals,
} from "./plan-page-tables.ts";
import {
  type FeatureNamer,
  holdsPlanRecord,
  planChoicesQuery,
  planNodes,
  type PlanRecord,
  type PlanRecordKind,
  type PlanTab,
  projectPlanQuery,
  projectTabs,
  streamsOfRelease,
  type ValuedRecords,
} from "./projects.ts";
import {
  planColumnTable,
  type PlanColumnTable,
  editsColumnsOn,
  planColumnTableOn,
  planPages,
  type ProjectsPageProps,
} from "./plan-page-settings.ts";
import {
  detailTabs,
  MilestoneDialog,
  panelId,
  panelTitleId,
  recordPanel,
} from "./plan-record-panel.tsx";
import { pendingId } from "./grid-drafts.ts";
import { useShowPerson } from "./record-links.ts";
import {
  newButtonId,
  newColumnId,
  PlanPageHeading,
  tabsId,
} from "./plan-page-heading.tsx";
import { planRecordActions } from "./plan-record-actions.ts";
import { focusRecordCell } from "./grid-row.tsx";
import type {
  RecordActions,
  RecordGridProps,
  RecordTable,
} from "./record-table.ts";
import { newRecordQuestion, useDiscardQuestion } from "./discard-question.tsx";
import { entered, type FormValues, newRecordId } from "./new-record-panel.tsx";
import {
  editsFeatureKinds,
  leavingFor,
  newActivityStart,
  addingActivity,
} from "./activity-list.tsx";
import { afterNote, leavingForms, useNoteEditing } from "./note-editing.tsx";
import { NewPlanRecordPanel } from "./new-plan-record-panel.tsx";
import { focusSoon } from "./focus.ts";
import { addingTo, useAddFromPanel } from "./add-from-panel.tsx";
import type { FormUnits } from "./record-editing.tsx";
import { releaseStreamsQuery } from "./releases.ts";
import { useSavedViews } from "./saved-views.tsx";
import { useSaving } from "./saving.ts";
import { type SidePanel, useNarrow } from "./side-panel.tsx";

const noStreams: ReleaseStream[] = [];

export const projectTabSchema = z.enum(projectTabs);

export function ProjectsPage({
  tab,
  onTab,
  approves = [],
  permissions = [],
  canEditColumns = false,
  editsFeatureTeams = false,
  view,
  onView,
  applied,
  onApply,
  canShareViews = false,
  open,
  onOpen,
  onMilestonesOf,
  onFeaturesOf,
  onCustomerFeatures,
  seesFeatures = true,
  onReleaseStream,
  activitiesOf,
  mode: givenMode,
  onMode,
  board,
  linkedColumn,
}: ProjectsPageProps) {
  const page =
    planPages[tab === "features" || tab === "activities" ? tab : "projects"];
  const planned = planColumnTableOn(tab);
  const query = useQuery(projectPlanQuery);
  const choicesQuery = useQuery(planChoicesQuery);
  const showPerson = useShowPerson();
  // New activity, which Projects stacks under a project's details, offers releases and effort's
  // units; they don't hold up Projects' own tabs, which need neither, but for the Proposals tab,
  // once the plan says Proposals has an Effort column.
  const loadsStreams = page.loadsStreams || activitiesOf !== undefined;
  const onProposals = tab === "proposals";
  const streamsQuery = useQuery({
    ...releaseStreamsQuery,
    enabled: loadsStreams,
  });
  const effort = useEffortConversions(
    onProposals ? query.data?.proposalColumns.fields : undefined,
    { always: page.loadsEffort },
  );
  // Read for New activity alone, into the same cache, so it never holds up or fails a tab.
  useEffortConversions(undefined, { always: activitiesOf !== undefined });
  const mode = givenMode ?? "table";
  const onBoard = tab === "features" && mode === "board";
  const tableTimeline = useTimelineSwitch(mode);
  const [now] = useState(today);
  const settingsPending =
    (page.loadsStreams && streamsQuery.isPending) || effort.loading;
  const editsColumns = editsColumnsOn(tab, canEditColumns);
  // Every list a new column could draw on; the plan holds only those columns already do.
  const listsToOffer = useQuery({
    ...listsQuery,
    enabled: editsColumns,
  });
  const columnDialog = useColumnDialog();
  const choicesSettled = choicesQuery.isSuccess && !settingsPending;
  const narrow = useNarrow();
  const saving =
    useIsMutating({ mutationKey: [...projectPlanQuery.queryKey, "change"] }) >
    0;
  // What is being entered for a new record, on the tab it is being added to.
  const [beingAdded, setBeingAdded] = useState<{
    tab: PlanTab;
    values: FormValues;
    // What the form started with, such as the project Activities is filtered to, which isn't
    // anything entered.
    starting?: FormValues;
    units: FormUnits;
    saving?: boolean;
  }>();
  // Each New starts a form afresh, with none of a discarded one's fields.
  const [forms, setForms] = useState(0);
  const form = beingAdded?.tab === tab ? beingAdded : undefined;
  const notes = useNoteEditing(panelTitleId);
  const note = notes.note(form === undefined ? open : newRecordId);
  // The record just added, whose details show once the plan has it.
  const [justAdded, setJustAdded] = useState<string>();
  const openedAdded = useRef<string>(undefined);
  const question = useDiscardQuestion();
  useEffect(() => {
    if (
      justAdded === undefined ||
      query.data === undefined ||
      !holdsPlanRecord(query.data, justAdded)
    ) {
      return;
    }
    if (openedAdded.current === justAdded) return;
    openedAdded.current = justAdded;
    onOpen?.(justAdded);
  }, [justAdded, query.data, onOpen]);
  const [decision, setDecision] = useState<Decision>();
  const [deciding, setDeciding] = useState(false);
  // A milestone being added to a project, or changed, in the project's panel.
  const [milestoneDialog, setMilestoneDialog] = useState<
    { project: Project; milestone?: Milestone } | undefined
  >();
  const [dialogOpened, setDialogOpened] = useState(false);
  // Each tab, and Features, keeps saved views of its own.
  const views = useSavedViews({
    table: tab,
    within: projectPlanQuery.queryKey,
    view,
    applied,
    mode: givenMode,
    onApply,
    canShare: canShareViews,
    blocked: deciding || dialogOpened || columnDialog.opened,
  });
  const changes = useSaving<ProjectPlan>({
    queryKey: projectPlanQuery.queryKey,
    removed: "Someone else has removed this. The plan has been refreshed.",
    blocked: deciding || dialogOpened || columnDialog.opened || views.opened,
  });
  const { shown, undoable } = changes;
  const canEdit = query.data !== undefined && page.mayEdit(query.data);
  const newReady = query.isSuccess && choicesSettled;
  // The release streams, which Features and Activities load, and Projects for New activity.
  const streams = streamsQuery.data?.streams ?? noStreams;
  const planShown = usePlanShown({
    plan: query.data,
    picks: choicesQuery.data,
    streams,
    effort: effort.conversions,
    view,
    seesActivities: activitiesOf !== undefined,
  });

  const { changeReason, actionsFor, milestoneMenu } = planRecordActions({
    changes,
    plan: query.data,
    streams,
    approves,
    onDecision: (decision) => {
      setDecision(decision);
      setDeciding(true);
    },
  });

  const linked = useAddFromPanel({
    canAdd:
      query.data !== undefined && query.data.canEdit && form === undefined,
    canAddFeatures: query.data?.canEditFeatures === true,
    units: view.units,
    actionsFor,
  });
  // Anything that would close a form asks first, while it holds something.
  const leave = (go: () => void) => {
    leavingForms(
      [
        {
          saving: beingAdded?.saving === true,
          question:
            beingAdded !== undefined && entered(beingAdded)
              ? newRecordQuestion(wordsOf(beingAdded.tab).one)
              : undefined,
          close: () => {
            setBeingAdded(undefined);
          },
        },
        linked,
      ],
      notes,
      question.ask,
      go,
    );
  };
  const { addsFor } = linked;

  let content: ReactNode;
  if (query.isPending || choicesQuery.isPending || settingsPending) {
    content = <Loader role="status" aria-label="Loading" />;
  } else if (
    query.isError ||
    choicesQuery.isError ||
    (page.loadsStreams && streamsQuery.isError) ||
    effort.failed ||
    listsToOffer.isError ||
    planShown === undefined
  ) {
    content = (
      <LoadProblem
        what={`the ${wordsOf(tab).noun}`}
        onRetry={() => {
          void query.refetch();
          void choicesQuery.refetch();
          if (page.loadsStreams) void streamsQuery.refetch();
          effort.retry();
          if (editsColumns) void listsToOffer.refetch();
        }}
      />
    );
  } else {
    const plan = query.data;
    const { choices, customerLinks } = planShown;
    // Where a project's activities are shown and added, for a role that sees them.
    const projectActivitiesOf =
      activitiesOf === undefined
        ? undefined
        : leavingFor(
            {
              ...activitiesOf,
              add: addingActivity(linked.addActivity, "projectId"),
            },
            leave,
          );
    const nodes = planNodes(plan, streams);
    const showStream = (streamId: string) => {
      onReleaseStream?.(streamId);
    };
    const openRecord = (record: { id: string }) => {
      leave(() => {
        onOpen?.(record.id);
      });
    };
    const showMilestonesOf = (project: Project) => {
      leave(() => {
        onMilestonesOf?.(project);
      });
    };
    const showFeaturesOf =
      (type: FeatureNamer["type"]) => (record: { id: string }) => {
        leave(() => {
          onFeaturesOf?.({ type, id: record.id });
        });
      };
    const showCustomerFeatures = (customer: Customer) => {
      leave(() => {
        onCustomerFeatures?.(customer);
      });
    };
    const closeOpen = () => {
      leave(() => {
        onOpen?.(undefined);
        if (onBoard) focusCard(String(open));
        else focusRecordCell(String(open), "name");
      });
    };
    const panel = recordPanel({
      tab,
      plan,
      choices,
      open,
      narrow,
      show: view.show,
      units: view,
      editsKind: (type) =>
        type === "feature" || type === "activity"
          ? editsFeatureKinds(plan.canEditFeatures, view.show)
          : view.show !== "live" && plan.canEdit,
      editsFeatureTeams,
      approves,
      seesFeatures,
      nodes,
      onClose: closeOpen,
      menu: milestoneMenu((project, milestone) => {
        setMilestoneDialog(
          milestone === undefined ? { project } : { project, milestone },
        );
        setDialogOpened(true);
      }),
      showMilestones: showMilestonesOf,
      showFeatures: showFeaturesOf("proposal"),
      activitiesOf: projectActivitiesOf,
      follow: {
        showRecord: (next, id) => {
          // The tab is always one of the fixed tabs.
          // eslint-disable-next-line security/detect-object-injection
          if (detailTabs[tab].some((one) => one === next)) {
            openRecord({ id });
          } else onTab?.(next, id);
        },
        showStream,
        showRelease: (releaseId) => {
          streamsOfRelease(streams, releaseId).forEach(showStream);
        },
        showPerson: (personId) => {
          leave(() => {
            showPerson(personId);
          });
        },
      },
      onChange: (type, record, change) => {
        actionsFor<PlanRecord, unknown>(type).update(record, change);
      },
      changeReason,
      notes,
      adds: addsFor,
    });
    const shared = {
      canEdit,
      approves,
      saving,
      view,
      onView,
      saved: views.saved,
      selected: open,
      closeSelected: closeOpen,
      timeline: onMode && tableTimeline.timeline,
    };
    // What the role may change on a feature beyond its own fields, here and in a New feature form.
    const featureEdits = { editsCommitments: plan.canEdit, editsFeatureTeams };
    // The form takes the panel's place while a record is being added.
    function panelsWith<Rec extends PlanRecord, Request>(
      type: PlanRecordKind,
      tableOf: () => RecordTable<Rec, PlanChange, Request>,
      records: readonly Rec[],
      actions: RecordActions<Rec, PlanChange, Request>,
    ): SidePanel[] {
      const writing = note === undefined ? [] : [note];
      if (form === undefined) {
        const adding = linked.panel({
          plan,
          choices,
          featureEdits,
          narrow,
          notes,
          ask: question.ask,
        });
        return [
          ...(panel === undefined ? [] : [panel]),
          ...(adding === undefined ? [] : [adding]),
          ...writing,
        ];
      }
      return [
        {
          key: "record",
          id: panelId,
          name: "details",
          node: (
            <NewPlanRecordPanel
              key={forms}
              title={`New ${wordsOf(tab).one}`}
              table={tableOf()}
              records={records}
              values={form.values}
              saving={form.saving === true}
              narrow={narrow}
              panelId={panelId}
              {...(planned === undefined
                ? {}
                : { added: planned.columns(plan) })}
              notes={notes}
              units={form.units}
              onUnits={(units) => {
                setBeingAdded((current) => current && { ...current, units });
              }}
              onValue={(key, value) => {
                setBeingAdded(
                  (current) =>
                    current && {
                      ...current,
                      values: { ...current.values, [key]: value },
                    },
                );
              }}
              onAdd={(request, refused) => {
                afterNote(notes, question.ask, () => {
                  const pending = { ...form, saving: true };
                  setBeingAdded(pending);
                  actions.add(
                    [{ id: pendingId(), request }],
                    ([saved]) => {
                      setBeingAdded(undefined);
                      if (type === "milestone") {
                        focusSoon(newButtonId);
                      } else setJustAdded(saved);
                    },
                    () => {
                      setBeingAdded({ ...pending, saving: false });
                    },
                    refused,
                  );
                });
              }}
              onCancel={() => {
                leave(() => {
                  focusSoon(newButtonId);
                });
              }}
            />
          ),
        },
        ...writing,
      ];
    }
    // A kind's table with New in the pickers that offer it, and the same made now, for its New form.
    function withAdds<Rec extends PlanRecord, Request, Handlers extends object>(
      type: PlanRecordKind,
      { make, handlers, from }: MakingTable<Rec, PlanChange, Request, Handlers>,
    ) {
      const adds = addsFor(type);
      const making = {
        make: (latest: Handlers) => addingTo(make(latest), adds),
        handlers,
        from: [...from, [...adds.keys()].join()],
      };
      return { making, tableOf: () => making.make(handlers) };
    }
    function gridOf<Rec extends PlanRecord, Request, Handlers extends object>(
      type: PlanRecordKind,
      given: MakingTable<Rec, PlanChange, Request, Handlers>,
      records: Rec[],
    ): ReactElement {
      const actions = actionsFor<Rec, Request>(type);
      const { making, tableOf } = withAdds(type, given);
      return (
        <TableTips>
          <PlanGrid
            {...shared}
            panels={panelsWith(type, tableOf, records, actions)}
            records={records}
            making={making}
            actions={actions}
          />
        </TableTips>
      );
    }
    // A table taking added columns, with the columns added to it and the dialog that sets them up.
    function valuedGrid<
      Table extends PlanTable,
      Request,
      Handlers extends object,
    >(
      columnsOf: PlanColumnTable<Table>,
      given: MakingTable<ValuedRecords[Table], PlanChange, Request, Handlers>,
      records: ValuedRecords[Table][],
      extra: Partial<
        Pick<
          RecordGridProps<ValuedRecords[Table], PlanChange, Request>,
          "pageParts" | "pageFilter" | "body" | "viewChoices"
        >
      > & {
        key?: string;
        // The rows the table shows, when not every record, as the Board leaves out finished ones.
        rows?: ValuedRecords[Table][] | undefined;
      } = {},
    ): ReactElement {
      const type = columnsOf.kind;
      const { making, tableOf } = withAdds(type, given);
      const actions: RecordActions<ValuedRecords[Table], PlanChange, Request> =
        {
          ...actionsFor<ValuedRecords[Table], Request>(type),
          ...columnDraftActions(columnsOf.table, changes),
          editColumn: (field) => {
            columnDialog.open({ kind: "edit", field });
          },
          removeColumn: columnRemover(
            columnsOf.table,
            changes,
            columnsOf.withColumns,
          ),
        };
      const { fields, order, lists } = columnsOf.columns(plan);
      const { key, rows, ...parts } = extra;
      return (
        <>
          <TableTips>
            <MadeGrid
              key={key}
              {...shared}
              {...parts}
              linkedColumn={linkedColumn}
              panels={panelsWith(type, tableOf, records, actions)}
              records={rows ?? records}
              making={making}
              actions={actions}
              fields={fields}
              order={order}
              lists={lists}
              canEditColumns={canEditColumns}
            />
          </TableTips>
          <ColumnModal<ProjectPlan>
            state={columnDialog}
            table={columnsOf.table}
            fields={fields}
            lists={listsToOffer.data ?? lists}
            saving={changes}
            permissions={permissions}
            withColumns={columnsOf.withColumns}
            newColumnButton={newColumnId}
          />
        </>
      );
    }
    const filteredTo = view.filters.projectId?.any?.at(0);
    const grids: Readonly<Record<PlanTab, () => ReactElement>> = {
      features: () => {
        const offeredParts = cardPartSchema.options;
        // The Board leaves out finished features unless its view shows them; the table shows all.
        const finished = boardFeatures(
          plan.features,
          choices.featureStatuses,
          view,
          livePlanRecords,
        );
        return valuedGrid(
          planColumnTable("features"),
          makingFeatures(choices, featureEdits, onBoard, {
            onOpen: openRecord,
          }),
          plan.features,
          {
            // The table is drawn afresh in each mode, so it measures what it shows.
            key: mode,
            rows: onBoard ? finished.rows : undefined,
            viewChoices: onBoard ? finished.choices : undefined,
            pageParts: (shown) => boardParts(shown, streams, offeredParts),
            pageFilter: planShown.customerFilter,
            body:
              onBoard && board !== undefined
                ? (shown) => (
                    <FeatureBoard
                      shown={shown}
                      streams={streams}
                      choices={choicesQuery.data}
                      place={board.place}
                      onPlace={board.onPlace}
                      offeredParts={offeredParts}
                      open={open}
                      onOpen={openRecord}
                      today={now}
                    />
                  )
                : undefined,
          },
        );
      },
      activities: () =>
        valuedGrid(
          planColumnTable("activities"),
          makingActivities(choices, editsFeatureTeams, { onOpen: openRecord }),
          plan.activities,
        ),
      customers: () =>
        gridOf(
          "customer",
          makingCustomers(customerLinks, seesFeatures, {
            onOpen: openRecord,
            onFeatures: seesFeatures ? showCustomerFeatures : undefined,
          }),
          plan.customers,
        ),
      proposals: () =>
        valuedGrid(
          planColumnTable("proposals"),
          makingProposals(choices, {
            onOpen: openRecord,
            onFeatures: showFeaturesOf("proposal"),
          }),
          plan.proposals,
        ),
      milestones: () =>
        gridOf(
          "milestone",
          makingMilestones(plan.projects, filteredTo, {
            onProject: (milestone) => {
              leave(() => {
                onTab?.("projects", milestone.projectId);
              });
            },
          }),
          planShown.milestones,
        ),
      projects: () =>
        gridOf(
          "project",
          makingProjects(choices, {
            onOpen: openRecord,
            onMilestones: showMilestonesOf,
            onFeatures: showFeaturesOf("project"),
            showAll: projectActivitiesOf?.showAll,
          }),
          plan.projects,
        ),
    };
    // The tab is always one of the fixed tabs.
    // eslint-disable-next-line security/detect-object-injection
    content = grids[tab]();
  }

  return (
    <Stack gap="md" className={classes.tablePage}>
      <PlanPageHeading
        title={page.title}
        tabbed={page.tabbed}
        tab={tab}
        mode={mode}
        onMode={onMode}
        timeline={tableTimeline}
        canEditColumns={canEditColumns}
        canEdit={canEdit}
        show={view.show}
        columnsReady={query.isSuccess && listsToOffer.isSuccess}
        newReady={newReady}
        onTab={(next) => {
          leave(() => {
            onTab?.(next);
          });
        }}
        onNewColumn={() => {
          columnDialog.open({ kind: "new" });
        }}
        onNew={() => {
          leave(() => {
            onOpen?.(undefined);
            setForms((count) => count + 1);
            const starting =
              tab === "activities"
                ? // New shows only once the plan is read.
                  newActivityStart(
                    view.filters,
                    (query.data as ProjectPlan).projects,
                    streams,
                  )
                : {};
            setBeingAdded({
              tab,
              values: starting,
              starting,
              units: view.units,
            });
          });
        }}
      />
      {page.tabbed ? (
        <HeadingTabPanel key={tab} id={tabsId} tab={tab}>
          {content}
        </HeadingTabPanel>
      ) : (
        <Fragment key={tab}>{content}</Fragment>
      )}
      {question.dialog}
      {views.dialogs}
      <DecisionModal
        decision={decision}
        opened={deciding}
        onClose={() => {
          setDeciding(false);
        }}
        onDone={() => {
          setDeciding(false);
        }}
      />
      <MilestoneDialog
        opened={dialogOpened}
        editing={milestoneDialog}
        onClose={() => {
          setDialogOpened(false);
        }}
        onSaved={(changeSetId) => {
          setDialogOpened(false);
          const before = query.data as ProjectPlan;
          shown(
            (plan) => plan,
            changeSetId,
            () => {
              undoable(changeSetId, before);
            },
          );
        }}
      />
    </Stack>
  );
}
