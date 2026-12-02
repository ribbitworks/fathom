// SPDX-License-Identifier: Apache-2.0

// Capacity's Allocations: people and planned hires as rows and months as columns, each cell holding
// the features someone is allocated to that month, as approved, and as drafted for those who see
// drafts, with each group's capacity and the whole organization's. Those who allocate add an
// allocation in the panel beside the grid, from a month's cell or a row's menu.

import { type LoadMark, monthOf, monthsBetween } from "@fathom/shared";
import { Menu } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { type ComponentProps, useMemo, useState } from "react";
import {
  type Allocated,
  NewAllocationPanel,
  type WorkRead,
  workOptions,
} from "./allocate-panel.tsx";
import { useAllocating } from "./allocation-saving.ts";
import { planChoicesQuery, projectPlanQuery } from "./projects.ts";
import { releaseStreamsQuery } from "./releases.ts";
import { newRecordQuestion, useDiscardQuestion } from "./discard-question.tsx";
import { useNarrow } from "./side-panel.tsx";
import { formatMonth } from "./day-formats.ts";
import {
  allocationMonthsTable,
  allocationsQuery,
  marksFrom,
} from "./allocation-months.tsx";
import {
  allocatableIn,
  allocatedWork,
  allocationMonthRecords,
  type AllocationRow,
  firstAllocatable,
  namedIn,
} from "./allocation-rows.ts";
import { allocatedToGrouping } from "./allocation-groups.ts";
import { MonthGrid, type MonthGridProps } from "./month-grid.tsx";
import { useSavedViews } from "./saved-views.tsx";
import { orgChartQuery } from "./org-chart.ts";
import { monthManagers } from "./planned-hire-months.ts";
import { activeGrouping, emptyView } from "./table-view.ts";
import { keptByChoices, namedChoice } from "./view-choices.ts";
import {
  gridMonthsAround,
  readOnlyMonthActions,
  teamMonthsQuery,
} from "./team-months.tsx";

const overChoice = namedChoice("over");
const underChoice = namedChoice("under");

// Over and Under, each keeping the rows whose cells show it from the current month on.
const loadChoices = (
  marks: ReadonlyMap<AllocationRow, ReadonlySet<LoadMark>>,
) =>
  (
    [
      [overChoice, "Over", "over"],
      [underChoice, "Under", "under"],
    ] as const
  ).map(([choice, label, mark]) => ({
    choice,
    label,
    matches: (row: AllocationRow) => marks.get(row)?.has(mark) === true,
  }));

const newAllocationId = "new-allocation";
const newAllocation = "New allocation";

// The features and activities those who allocate may allocate to, as read; read for no one else.
function useAllocatableWork(allocates: boolean): WorkRead {
  const planRead = useQuery({ ...projectPlanQuery, enabled: allocates });
  const choicesRead = useQuery({ ...planChoicesQuery, enabled: allocates });
  const streamsRead = useQuery({ ...releaseStreamsQuery, enabled: allocates });
  const failed = planRead.isError || choicesRead.isError || streamsRead.isError;
  return useMemo(() => {
    const plan = planRead.data;
    const choices = choicesRead.data;
    const streams = streamsRead.data;
    if (failed) return "failed";
    return plan === undefined || choices === undefined || streams === undefined
      ? "loading"
      : workOptions({
          features: plan.features,
          activities: plan.activities,
          featureTeams: choices.featureTeams,
          owners: [
            ...streams.streams.flatMap((stream) => stream.releases),
            ...plan.projects,
          ],
        });
  }, [planRead.data, choicesRead.data, streamsRead.data, failed]);
}

// Reads the work to allocate to beside the grid, so the grid is drawn without waiting for it and
// isn't drawn again when it arrives.
function ReadsAllocatableWork({ allocates }: { allocates: boolean }) {
  useAllocatableWork(allocates);
  return null;
}

// New allocation with the work as it's read now, so a refetch reaches the open form without
// drawing the grid again.
function AllocationPanel(
  props: Omit<ComponentProps<typeof NewAllocationPanel>, "works">,
) {
  return <NewAllocationPanel {...props} works={useAllocatableWork(true)} />;
}

// Who a row allocates: its person, or its planned hire, by the name the row shows.
const allocatedOf = (row: AllocationRow): Allocated => ({
  name: row.madeName ?? row.name,
  ...(row.plannedHire === true
    ? { plannedHireId: row.personId }
    : { personId: row.personId }),
});

export function CapacityAllocations({
  allocates = false,
  byManager,
  groupsByWork = false,
  now,
  view,
  onView,
  applied,
  onApply,
  canShareViews,
}: MonthGridProps & {
  // Whether the reader allocates people, which their row's menu offers.
  allocates?: boolean;
}) {
  const [range] = useState(() => gridMonthsAround(now));
  const monthsRead = useQuery(teamMonthsQuery(range));
  const allocationsRead = useQuery(allocationsQuery);
  const views = useSavedViews({
    table: "capacity",
    within: allocationsQuery.queryKey,
    view,
    applied,
    onApply,
    canShare: canShareViews,
  });
  const chartRead = useQuery(orgChartQuery);
  const teamMonths = monthsRead.data;
  const allocations = allocationsRead.data;
  const chart = chartRead.data;
  const currentMonth = monthOf(now);
  // Grouped by what each is allocated to, which only a reader offered it can be.
  const byWork = groupsByWork && view.grouping === allocatedToGrouping;
  const show = view.show;
  // The work named as the Draft view shows it, for the rows and the filter alike.
  const sources = useMemo(
    () =>
      teamMonths === undefined ||
      allocations === undefined ||
      chart === undefined
        ? undefined
        : {
            teamMonths,
            allocations: namedIn(allocations, show),
            chart,
          },
    [teamMonths, allocations, chart, show],
  );
  const table = useMemo(
    () =>
      sources === undefined
        ? undefined
        : allocationMonthsTable({
            teamMonths: sources.teamMonths,
            works: allocatedWork(sources.allocations),
            allocations: sources.allocations.allocations,
            managers: byManager
              ? monthManagers(sources.teamMonths, sources.chart)
              : undefined,
            currentMonth,
            show: view.show,
            byWork,
            offersWork: groupsByWork,
            bufferPercent: sources.allocations.bufferPercent,
          }),
    [sources, byManager, currentMonth, view.show, byWork, groupsByWork],
  );
  const grouping = activeGrouping(view, table?.groupings)?.key;
  const records = useMemo(
    () =>
      sources === undefined
        ? []
        : allocationMonthRecords({ ...sources, grouping, show: view.show }),
    [sources, grouping, view.show],
  );
  // Each row's marks, worked out once for both choices and kept while the view changes otherwise.
  // A row for one feature holds part of someone's month, so it takes the marks of their whole row.
  const marks = useMemo(() => {
    if (sources === undefined) return new Map<AllocationRow, Set<LoadMark>>();
    const marksOf = (row: AllocationRow) =>
      marksFrom(row, sources.teamMonths.months, currentMonth, view.show);
    const wholeRows = byWork
      ? new Map(
          allocationMonthRecords({
            ...sources,
            grouping: undefined,
            show: view.show,
          }).map((row) => [row.personId, marksOf(row)]),
        )
      : undefined;
    return new Map(
      records.map((row) => [
        row,
        wholeRows === undefined
          ? marksOf(row)
          : // Everyone with a row has a whole row too.
            (wholeRows.get(row.personId) as ReadonlySet<LoadMark>),
      ]),
    );
  }, [sources, records, currentMonth, view.show, byWork]);
  const overOn = overChoice.on(view);
  const underOn = underChoice.on(view);
  const narrow = useNarrow();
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
  const [saving, setSaving] = useState(false);
  // Whether anything is entered in the form, so leaving it asks first.
  const [entered, setEntered] = useState(false);
  const discard = useDiscardQuestion();
  // Leaves the form, asking first when anything is entered, then does what was asked.
  const leaving = (then: () => void) => {
    discard.ask(entered ? newRecordQuestion("allocation") : undefined, then);
  };
  // Opens New allocation for a row from a month, asking first if another holds anything entered.
  const openNew = (
    row: AllocationRow,
    from: string,
    focusBack: (() => void) | undefined,
  ) => {
    leaving(() => {
      setEntered(false);
      setAdding((before) => ({
        row,
        from,
        focusBack,
        opening: (before?.opening ?? 0) + 1,
      }));
    });
  };
  // What a month's pencil is called, and opening New allocation from that month.
  const newFrom = (row: AllocationRow, month: string) =>
    `New allocation for ${allocatedOf(row).name} from ${formatMonth(month)}`;
  const opensFrom = (month: string) => ({
    label: (row: AllocationRow) => newFrom(row, month),
    offered: (row: AllocationRow) => allocatableIn(row, month),
    open: (row: AllocationRow, focusBack: () => void) => {
      openNew(row, month, focusBack);
    },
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
            // Each month's cell that can be allocated opens New allocation from that month, by its
            // pencil or Enter.
            columnsFor: (...given: Parameters<typeof table.columnsFor>) =>
              table.columnsFor(...given).map((column) =>
                months.includes(column.key)
                  ? {
                      ...column,
                      opens: opensFrom(column.key),
                    }
                  : column,
              ),
            menuItems: (
              row: AllocationRow,
              focusBack: (() => void) | undefined,
            ) => (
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
            ),
          },
    // The question's state changes as the form is filled in, which the items read when chosen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [table, allocates, months, currentMonth, entered, saving],
  );
  const panels =
    adding === undefined
      ? undefined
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
  // The question asked before leaving the form, beside it while it's open.
  const withQuestion = panels?.map((panel) => ({
    ...panel,
    node: (
      <>
        {panel.node}
        {discard.dialog}
      </>
    ),
  }));
  const kept = useMemo(
    () =>
      keptByChoices({
        rows: records,
        choices: loadChoices(marks),
        // The view as far as the choices read it, so the rows stay the same while the rest changes.
        view: overChoice.turned(underChoice.turned(emptyView, underOn), overOn),
      }),
    [records, marks, overOn, underOn],
  );
  return (
    <>
      <ReadsAllocatableWork allocates={allocates} />
      <MonthGrid
        what="the allocations"
        reads={[monthsRead, allocationsRead, chartRead]}
        table={shownTable}
        records={kept.rows}
        rowActions={allocates}
        panels={withQuestion}
        viewChoices={kept.choices}
        actions={readOnlyMonthActions}
        canEdit={false}
        now={now}
        range={range}
        view={view}
        onView={onView}
        views={views}
      />
    </>
  );
}
