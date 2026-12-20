// SPDX-License-Identifier: Apache-2.0

// Capacity's Allocations: people and planned hires as rows and months as columns, each cell holding
// the features someone is allocated to that month, with panels beside the grid for those who allocate.

import {
  type Allocation,
  type DecidedKind,
  monthOf,
  monthsBetween,
} from "@fathom/shared";
import { useAllocationDeciding } from "./allocation-deciding.tsx";
import {
  allocatedOf,
  allocationsByPerson,
  holderIdOf,
} from "./allocation-holders.ts";
import { monthGridExport } from "./month-grid-export.ts";
import { holderOf, workIdOf } from "./allocation-draft-words.ts";
import { Menu } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { allocationIds } from "./allocate-panel.tsx";
import {
  AllocationPanel,
  OfferedWork,
  ReadsAllocatableWork,
  useWorkChoices,
  type WorkChoice,
} from "./allocatable-work.tsx";
import { editableLines, withMonthEdits } from "./allocation-month-edits.tsx";
import {
  AllocationDetails,
  allocationRuns,
  changeButtonId,
  changeRun,
  EndAllocationPanel,
  endButtonId,
} from "./allocation-details.tsx";
import { viewedDraft } from "./status-mark.tsx";
import { useAllocationRecords } from "./allocation-records.ts";
import { showOnOpening } from "./details-focus.ts";
import { focusSoon } from "./focus.ts";
import { useAllocating, useAllocatingMonth } from "./allocation-saving.ts";
import {
  changesQuestion,
  newRecordQuestion,
  useDiscardQuestion,
} from "./discard-question.tsx";
import { type SidePanel, useNarrow } from "./side-panel.tsx";
import {
  allocationMonthsTable,
  allocationsQuery,
} from "./allocation-months.tsx";
import {
  allocatableIn,
  namedWork,
  employmentAhead,
  type AllocationRow,
  firstAllocatable,
  monthsBefore,
  namedIn,
} from "./allocation-rows.ts";
import {
  loadChoices,
  overChoice,
  underChoice,
  warningsChoice,
} from "./load-choices.ts";
import { allocatedToGrouping } from "./allocation-groups.ts";
import {
  MonthGrid,
  type MonthGridProps,
  peopleCounting,
  useViewMonths,
} from "./month-grid.tsx";
import { useSavedViews } from "./saved-views.tsx";
import { orgChartQuery } from "./org-chart.ts";
import { featureTeamsQuery } from "./feature-teams.ts";
import { today } from "./today.ts";
import {
  headedTeams,
  managersRenamed,
  namedAsShown,
  personRenames,
} from "./capacity-names.ts";
import { monthManagers } from "./planned-hire-months.ts";
import { activeGrouping, emptyView } from "./table-view.ts";
import { keptByChoices } from "./view-choices.ts";
import {
  gridMonthsAround,
  peopleRows,
  teamMonthsQuery,
} from "./team-months.tsx";
import { PanelMenusContext } from "./panel-menu.tsx";

const noKinds: readonly DecidedKind[] = [];

const newAllocationId = "new-allocation";
const newAllocation = "New allocation";

const allocationDetailsId = "allocation-details";
const changeAllocationId = "change-allocation";
const endAllocationId = "end-allocation";

// The allocation whose details are shown, by its ID, where focus goes once they close, and the form
// stacked under them, with how many times one has opened, so each starts afresh.
interface Showing {
  id: string;
  focusBack: (() => void) | undefined;
  form?: "change" | "end" | undefined;
  opening: number;
}

export function CapacityAllocations({
  allocates = false,
  byManager,
  exportAccess,
  groupsByWork = false,
  now,
  view,
  onView,
  applied,
  onApply,
  canShareViews,
  day,
  onDay,
  open,
  onOpen,
  approves = noKinds,
}: MonthGridProps & {
  // The kinds of draft the reader's role approves and rejects; allocations among them offer each
  // row's drafts, and an allocation's, to approve or reject.
  approves?: readonly DecidedKind[] | undefined;
  // Whether the reader allocates people, which their row's menu offers.
  allocates?: boolean;
  // The allocation whose details are shown, as the address keeps it, and showing or closing them,
  // pushing the address, or replacing it for one gone.
  open?: string | undefined;
  onOpen: (id: string | undefined, replace?: boolean) => void;
}) {
  const [range] = useState(() => gridMonthsAround(now));
  const viewMonths = useViewMonths({
    day,
    now,
    range,
    onApply,
    onDay,
  });
  const monthsRead = useQuery(teamMonthsQuery(range));
  const allocationsRead = useQuery(allocationsQuery);
  const views = useSavedViews({
    table: "capacity",
    within: allocationsQuery.queryKey,
    view,
    applied,
    onApply: viewMonths.onApply,
    canShare: canShareViews,
    time: viewMonths.time,
  });
  const chartRead = useQuery(orgChartQuery);
  const teamsRead = useQuery(featureTeamsQuery);
  const teamMonths = monthsRead.data;
  const allocations = allocationsRead.data;
  const chart = chartRead.data;
  const teams = teamsRead.data;
  const currentMonth = monthOf(now);
  // Grouped by what each is allocated to, which only a reader offered it can be.
  const byWork = groupsByWork && view.grouping === allocatedToGrouping;
  const show = view.show;
  const clockDay = today();
  // The work, people and teams named as the Draft view shows them, for the rows and the filter
  // alike.
  const sources = useMemo(() => {
    if (
      teamMonths === undefined ||
      allocations === undefined ||
      chart === undefined ||
      teams === undefined
    )
      return undefined;
    const renames = personRenames(teamMonths);
    const named = namedAsShown({ teamMonths, chart }, renames, show);
    return {
      teamMonths: {
        ...named.teamMonths,
        teams: headedTeams(teamMonths.teams, teams, {
          show,
          day: now,
          now: clockDay,
        }),
      },
      allocations: namedIn(allocations, show),
      chart: named.chart,
      renames,
    };
  }, [teamMonths, allocations, chart, teams, show, now, clockDay]);
  const allocate = useAllocating(false);
  // The row being allocated from its menu, the month the form starts from, and where focus goes
  // once it closes.
  const [adding, setAdding] = useState<{
    row: AllocationRow;
    from: string;
    focusBack: (() => void) | undefined;
    // How many times the form has opened, so each opening starts it afresh.
    opening: number;
  }>();
  // The allocation shown, as the row's menu reads it when chosen, without the table, which the grid
  // draws its rows from, being made again each time details open or close.
  const opened = useRef(open);
  useLayoutEffect(() => {
    opened.current = open;
  });
  // For the allocation whose details are shown: where focus goes once they close, and the form
  // stacked under them, with how many times one has opened, so each starts afresh.
  const [showingState, setShowing] = useState<Showing>();
  // As the address names it, opened from there, such as by Back or a link, with nothing stacked.
  const showing: Showing | undefined =
    open === undefined
      ? undefined
      : showingState?.id === open
        ? showingState
        : { id: open, focusBack: undefined, opening: 0 };
  const [saving, setSaving] = useState(false);
  // Whether anything is entered in the form, so leaving it asks first.
  const [entered, setEntered] = useState(false);
  const discard = useDiscardQuestion();
  // Leaves the form, asking first when anything is entered, then does what was asked.
  const leaving = (then: () => void) => {
    discard.ask(
      !entered
        ? undefined
        : adding === undefined
          ? changesQuestion("allocation")
          : newRecordQuestion("allocation"),
      then,
    );
  };
  // Opens New allocation for a row from a month, asking first if another holds anything entered.
  const openNew = (
    row: AllocationRow,
    from: string,
    focusBack: (() => void) | undefined,
  ) => {
    leaving(() => {
      setEntered(false);
      if (opened.current !== undefined) onOpen(undefined);
      setAdding((before) => ({
        row,
        from,
        focusBack,
        opening: (before?.opening ?? 0) + 1,
      }));
    });
  };
  // Shows an allocation's details, from a click on its line or the row's menu, in place of a form.
  const openDetails = (
    row: AllocationRow,
    workId: string,
    focusBack: (() => void) | undefined,
    keepsFocus = false,
  ) => {
    // Every line and menu item names an allocation the grid was drawn from.
    const { id } = allocations?.allocations.find(
      (allocation) =>
        holderOf(allocation) === row.personId &&
        workIdOf(allocation) === workId,
    ) as Allocation;
    leaving(() => {
      setEntered(false);
      setAdding(undefined);
      setShowing({ id, focusBack, opening: 0 });
      if (keepsFocus) showOnOpening(id);
      onOpen(id);
    });
  };
  const table = useMemo(
    () =>
      sources === undefined
        ? undefined
        : allocationMonthsTable({
            teamMonths: sources.teamMonths,
            works: namedWork(sources.allocations),
            allocations: sources.allocations.allocations,
            managers: byManager
              ? managersRenamed(
                  monthManagers(sources.teamMonths, sources.chart),
                  sources.renames,
                )
              : undefined,
            currentMonth,
            show: view.show,
            byWork,
            onLine: allocates ? openDetails : undefined,
            offersWork: groupsByWork,
            bufferPercent: sources.allocations.bufferPercent,
            monthHours: sources.allocations.monthHours,
          }),
    // Opening details reads the form's state when a line is clicked.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      sources,
      byManager,
      currentMonth,
      view.show,
      byWork,
      groupsByWork,
      allocates,
      entered,
    ],
  );
  const grouping = activeGrouping(view, table?.groupings)?.key;
  const { records, marks } = useAllocationRecords({
    sources,
    grouping,
    byWork,
    currentMonth,
    show,
  });
  const overOn = overChoice.on(view);
  const underOn = underChoice.on(view);
  const warningsOn = warningsChoice.on(view);
  const narrow = useNarrow();
  // A row's allocations, each by its work's name as the Draft view shows it, in the order named.
  // Worked out once for each read, since every row's menu asks as the grid is drawn.
  const allocatedBy = useMemo(
    () => sources && allocationsByPerson(sources.allocations),
    [sources],
  );
  const allocationsOf = (row: AllocationRow) =>
    allocatedBy?.get(row.personId) ?? [];
  const allocateMonth = useAllocatingMonth();
  // The activities the allocations name, so a line's change names its work as one.
  const activityIds = useMemo(
    () => new Set(allocations?.activities.map(({ id }) => id)),
    [allocations],
  );
  // A month's lines edited in its cell, from the current month on.
  const monthEditsOf = (month: string) => ({
    name: (row: AllocationRow) => allocatedOf(row).name,
    // Work still there outside someone's employment can be taken off.
    allows: (row: AllocationRow) =>
      allocatableIn(row, month) || editableLines(row, month).length > 0,
    endsOnly: (row: AllocationRow) => peopleRows.outside(row, month)?.tip,
    lines: (row: AllocationRow) => editableLines(row, month),
    useChoices: useWorkChoices,
    subject: (
      row: AllocationRow,
      key: string,
      choices: readonly WorkChoice[],
    ) => ({
      ...holderIdOf(row),
      ...(activityIds.has(key) ||
      choices.some(({ value, activity }) => value === key && activity)
        ? { activityId: key }
        : { featureId: key }),
    }),
    save: allocateMonth,
    adds: "Add work",
  });
  const close = () => {
    const back = adding?.focusBack;
    setAdding(undefined);
    setEntered(false);
    back?.();
  };
  const months = useMemo(
    () => monthsBetween(range.from, range.to),
    [range.from, range.to],
  );
  // The table, with New allocation in each row's menu for those who allocate, from the first time
  // it's drawn, so the rows' ⋯ don't appear later.
  const shownTable = useMemo(
    () =>
      table === undefined || !allocates
        ? table
        : {
            ...table,
            // Each month's cell from the current month on edits its lines in place, by two clicks,
            // Enter or typing; earlier months are read only.
            columnsFor: (...given: Parameters<typeof table.columnsFor>) =>
              table
                .columnsFor(...given)
                .map((column) =>
                  months.includes(column.key)
                    ? withMonthEdits(
                        column,
                        column.key,
                        currentMonth,
                        view.show !== "live",
                        monthEditsOf(column.key),
                      )
                    : column,
                ),
            menuItems: (
              row: AllocationRow,
              focusBack: (() => void) | undefined,
            ) => (
              <>
                <Menu.Item
                  // One change saves at a time, the form waiting for it.
                  disabled={saving}
                  onClick={() => {
                    openNew(
                      row,
                      firstAllocatable(row, months, currentMonth),
                      focusBack,
                    );
                  }}
                >
                  {newAllocation}
                </Menu.Item>
                {/* Each allocation's details, reached by keyboard here, as a click on its line does. */}
                {allocationsOf(row).map(({ workId, name }) => (
                  <Menu.Item
                    key={workId}
                    disabled={saving}
                    onClick={() => {
                      openDetails(row, workId, focusBack);
                    }}
                  >
                    Show details of {name}
                  </Menu.Item>
                ))}
              </>
            ),
          },
    // The question's state changes as the form is filled in, which the items read when chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      table,
      allocates,
      months,
      currentMonth,
      entered,
      saving,
      view.show,
      activityIds,
    ],
  );
  const deciding = useAllocationDeciding({
    table: shownTable,
    records,
    allocatedBy,
    approves,
  });
  // The allocation shown, as the server sends it, once it's read, with the row of whoever holds it
  // and the work's name; gone once it's taken off, or for a link to one the reader can't see.
  const shown =
    showing === undefined
      ? undefined
      : allocations?.allocations.find(({ id }) => id === showing.id);
  const shownRow =
    shown && records.find(({ personId }) => personId === holderOf(shown));
  const shownName =
    shown &&
    shownRow &&
    allocationsOf(shownRow).find(({ workId }) => workId === workIdOf(shown))
      ?.name;
  // Once the allocation shown is gone, such as when its draft adding it is discarded, its details
  // close, replacing the address, rather than coming back should it be added again, and focus goes
  // back where they were opened from. Only once the grid's rows are read too, since the allocations
  // may be read already, as when the Drafts page links to one.
  const gone = showing !== undefined && sources !== undefined && !shownName;
  const goneBack = gone ? showing.focusBack : undefined;
  useEffect(() => {
    if (!gone) return;
    onOpen(undefined, true);
    goneBack?.();
  }, [gone, goneBack, onOpen]);
  // Opens Change or End under the details, afresh, or closes it, back to the details.
  const stack = (form: "change" | "end" | undefined) => {
    setEntered(false);
    setShowing(showing && { ...showing, form, opening: showing.opening + 1 });
  };
  const closeForm = () => {
    const closed = showing?.form;
    stack(undefined);
    focusSoon(
      closed === "end"
        ? endButtonId(allocationDetailsId)
        : changeButtonId(allocationDetailsId),
    );
  };
  const saveChange = (
    change: Parameters<typeof allocate>[0],
    name: string,
    refused: Parameters<typeof allocate>[1]["onRefused"],
  ) => {
    setSaving(true);
    allocate(change, {
      name,
      onRefused: refused,
      onSaved: () => {
        setSaving(false);
        closeForm();
      },
      onFailed: () => {
        setSaving(false);
      },
    });
  };
  const detailsPanels = (): SidePanel[] => {
    if (
      showing === undefined ||
      shown === undefined ||
      shownRow === undefined ||
      shownName === undefined
    ) {
      return [];
    }
    const workId = workIdOf(shown);
    const allocated = allocatedOf(shownRow);
    const title = `${allocated.name}: ${shownName}`;
    const ids = allocationIds(allocated, {
      kind: shown.featureId === null ? "activityId" : "featureId",
      value: workId,
    });
    // The draft as the grid shows it, by the Draft menu, and the months it gives, with the live
    // months beside them.
    const { draft, live: waits } = viewedDraft(shown.draft, view.show);
    const draftedMonths = (drafted: NonNullable<typeof shown.draft>) =>
      drafted.action === "deleted" ? {} : drafted.months;
    const months = draft === undefined ? shown.months : draftedMonths(draft);
    const live = draft && shown.months;
    // Under Live only, the runs a waiting draft changes keep its mark, Live's dot, as their cells do.
    const marking = waits ? shown.draft : draft;
    const changing = changeRun(allocationRuns(months), currentMonth);
    const details: SidePanel = {
      key: allocationDetailsId,
      id: allocationDetailsId,
      name: "details",
      node: (
        // The work as the form offers it; none for work it can't be allocated to, which can't change.
        <PanelMenusContext value={deciding.detailsMenu(shown)}>
          <OfferedWork workId={workId}>
            {(offered) => (
              <AllocationDetails
                id={allocationDetailsId}
                allocationId={shown.id}
                title={title}
                person={allocated.name}
                work={shownName}
                team={offered?.team}
                changes={offered !== undefined}
                saving={saving}
                months={months}
                live={live}
                before={monthsBefore(shown)}
                draft={marking}
                drafted={
                  marking === undefined ? undefined : draftedMonths(marking)
                }
                narrow={narrow}
                onChange={() => {
                  leaving(() => {
                    stack("change");
                  });
                }}
                onEnd={() => {
                  leaving(() => {
                    stack("end");
                  });
                }}
                onClose={() => {
                  // A change saving keeps its form, as the form's own × does.
                  if (saving) return;
                  leaving(() => {
                    setEntered(false);
                    setShowing(undefined);
                    onOpen(undefined);
                    showing.focusBack?.();
                  });
                }}
              />
            )}
          </OfferedWork>
        </PanelMenusContext>
      ),
    };
    const form: SidePanel | undefined =
      changing === undefined
        ? undefined
        : showing.form === "change"
          ? {
              key: changeAllocationId,
              id: changeAllocationId,
              name: "Change allocation",
              node: (
                <AllocationPanel
                  key={showing.opening}
                  panelId={changeAllocationId}
                  subtitle={title}
                  allocated={allocated}
                  changing={{
                    work: workId,
                    percentage: changing.run.percentage,
                    to: changing.run.to,
                  }}
                  from={changing.from}
                  narrow={narrow}
                  saving={saving}
                  onEntered={setEntered}
                  onAllocate={(change, refused) => {
                    saveChange(change, allocated.name, refused);
                  }}
                  onCancel={() => {
                    leaving(closeForm);
                  }}
                />
              ),
            }
          : showing.form === "end"
            ? {
                key: endAllocationId,
                id: endAllocationId,
                name: "End allocation",
                node: (
                  <EndAllocationPanel
                    key={showing.opening}
                    panelId={endAllocationId}
                    subtitle={title}
                    from={currentMonth}
                    narrow={narrow}
                    saving={saving}
                    onEntered={setEntered}
                    onEnd={(stopFrom, refused) => {
                      saveChange(
                        {
                          ...ids,
                          percentage: null,
                          from: stopFrom,
                        },
                        allocated.name,
                        refused,
                      );
                    }}
                    onCancel={() => {
                      leaving(closeForm);
                    }}
                  />
                ),
              }
            : undefined;
    return form === undefined ? [details] : [details, form];
  };
  const panels =
    adding === undefined
      ? detailsPanels()
      : [
          {
            key: newAllocationId,
            id: newAllocationId,
            name: newAllocation,
            node: (
              <AllocationPanel
                key={adding.opening}
                panelId={newAllocationId}
                allocated={allocatedOf(adding.row)}
                ahead={
                  sources &&
                  employmentAhead(
                    adding.row,
                    sources.teamMonths.months,
                    currentMonth,
                  )
                }
                held={
                  new Map(
                    allocationsOf(adding.row).map(({ workId, months }) => [
                      workId,
                      months,
                    ]),
                  )
                }
                from={adding.from}
                narrow={narrow}
                saving={saving}
                onEntered={setEntered}
                onAllocate={(change, refused) => {
                  setSaving(true);
                  allocate(change, {
                    name: allocatedOf(adding.row).name,
                    onRefused: refused,
                    onSaved: () => {
                      setSaving(false);
                      close();
                    },
                    onFailed: () => {
                      setSaving(false);
                    },
                  });
                }}
                onCancel={() => {
                  leaving(close);
                }}
              />
            ),
          },
        ];
  // The question asked before leaving a form, beside the first panel while any is open.
  const withQuestion =
    panels.length === 0
      ? undefined
      : panels.map((panel, index) =>
          index === 0
            ? {
                ...panel,
                node: (
                  <>
                    {panel.node}
                    {discard.dialog}
                  </>
                ),
              }
            : panel,
        );
  const kept = useMemo(
    () =>
      keptByChoices({
        rows: records,
        choices: loadChoices(marks),
        // The view as far as the choices read it, so the rows stay the same while the rest changes.
        view: warningsChoice.turned(
          overChoice.turned(underChoice.turned(emptyView, underOn), overOn),
          warningsOn,
        ),
      }),
    [records, marks, overOn, underOn, warningsOn],
  );
  const { dataClasses, seesHiringPlan, seesEmployment } = exportAccess;
  const exported = useMemo(
    () =>
      monthGridExport<AllocationRow>(
        "allocations",
        { dataClasses, seesHiringPlan, seesEmployment },
        (rows) => rows.some(({ plannedHire }) => plannedHire),
      ),
    [dataClasses, seesHiringPlan, seesEmployment],
  );
  return (
    <>
      <ReadsAllocatableWork allocates={allocates} />
      <MonthGrid
        what="the allocations"
        counting={peopleCounting}
        exported={exported}
        reads={[monthsRead, allocationsRead, chartRead, teamsRead]}
        table={deciding.table}
        records={kept.rows}
        rowActions={allocates}
        panels={withQuestion}
        viewChoices={kept.choices}
        actions={deciding.actions}
        approves={approves}
        canEdit={false}
        now={now}
        range={range}
        opening={viewMonths.opening}
        counted={viewMonths.counted}
        view={view}
        onView={onView}
        views={views}
      />
      {deciding.modal}
    </>
  );
}
