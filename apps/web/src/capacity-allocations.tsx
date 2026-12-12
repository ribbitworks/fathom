// SPDX-License-Identifier: Apache-2.0

// Capacity's Allocations: people and planned hires as rows and months as columns, each cell holding
// the features someone is allocated to that month, as approved, and as drafted for those who see
// drafts, with each group's capacity and the whole organization's. Those who allocate add an
// allocation in the panel beside the grid, from a month's cell or a row's menu.

import {
  type Allocation,
  type AllocationMonths,
  type Allocations,
  type DecidedKind,
  type LoadMark,
  monthOf,
  monthsBetween,
} from "@fathom/shared";
import {
  type HeldAllocation,
  useAllocationDeciding,
} from "./allocation-deciding.tsx";
import { holderOf, workIdOf } from "./allocation-draft-words.ts";
import { Menu } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type Allocated, allocationIds } from "./allocate-panel.tsx";
import {
  AllocationPanel,
  OfferedWork,
  ReadsAllocatableWork,
} from "./allocatable-work.tsx";
import {
  AllocationDetails,
  allocationRuns,
  changeButtonId,
  changeRun,
  EndAllocationPanel,
  endButtonId,
} from "./allocation-details.tsx";
import { viewedDraft } from "./status-mark.tsx";
import { focusSoon } from "./focus.ts";
import { useAllocating } from "./allocation-saving.ts";
import {
  changesQuestion,
  newRecordQuestion,
  useDiscardQuestion,
} from "./discard-question.tsx";
import { type SidePanel, useNarrow } from "./side-panel.tsx";
import { formatMonth } from "./day-formats.ts";
import {
  allocationMonthsTable,
  allocationsQuery,
  marksFrom,
} from "./allocation-months.tsx";
import {
  allocatableIn,
  allocatedWork,
  employmentAhead,
  warned,
  allocationMonthRecords,
  type AllocationRow,
  firstAllocatable,
  namedIn,
} from "./allocation-rows.ts";
import { allocatedToGrouping } from "./allocation-groups.ts";
import {
  MonthGrid,
  type MonthGridProps,
  useViewMonths,
} from "./month-grid.tsx";
import { useSavedViews } from "./saved-views.tsx";
import { orgChartQuery } from "./org-chart.ts";
import { monthManagers } from "./planned-hire-months.ts";
import { activeGrouping, emptyView } from "./table-view.ts";
import { keptByChoices, namedChoice } from "./view-choices.ts";
import { gridMonthsAround, teamMonthsQuery } from "./team-months.tsx";
import { PanelMenusContext } from "./panel-menu.tsx";

const overChoice = namedChoice("over");
const underChoice = namedChoice("under");
const warningsChoice = namedChoice("warnings");

// Over and Under, each keeping the rows whose cells show it from the current month on, and
// Warnings, keeping those with work allocated outside employment.
const loadChoices = (
  marks: ReadonlyMap<AllocationRow, ReadonlySet<LoadMark>>,
) => [
  ...(
    [
      [overChoice, "Over", "over"],
      [underChoice, "Under", "under"],
    ] as const
  ).map(([choice, label, mark]) => ({
    choice,
    label,
    matches: (row: AllocationRow) => marks.get(row)?.has(mark) === true,
  })),
  { choice: warningsChoice, label: "Warnings", matches: warned },
];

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

// The months an allocation holds as its draft leaves them, as the server changes them.
const draftedMonths = ({ months, draft }: Allocation): AllocationMonths =>
  draft === undefined ? months : draft.action === "deleted" ? {} : draft.months;

// Each person's or planned hire's allocations, by the work's name as the Draft view shows it, in
// the order the work is named, with the months each holds as drafted.
function allocationsByPerson(
  named: Allocations,
): Map<string, HeldAllocation[]> {
  const held = new Map<string, Map<string, Allocation>>();
  for (const allocation of named.allocations) {
    const holder = holderOf(allocation);
    const works = held.get(holder) ?? new Map<string, Allocation>();
    works.set(workIdOf(allocation), allocation);
    held.set(holder, works);
  }
  const works = allocatedWork(named);
  return new Map(
    [...held].map(([holder, allocations]) => [
      holder,
      works.flatMap(({ id, name }) => {
        const allocation = allocations.get(id);
        return allocation === undefined
          ? []
          : [
              {
                workId: id,
                name,
                months: draftedMonths(allocation),
                allocation,
              },
            ];
      }),
    ]),
  );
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
      onOpen(id);
    });
  };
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
  // Everyone's whole rows, kept as the grouping changes between none and by work, since grouping by
  // work takes each row's marks from them.
  const wholeNeeded = grouping === undefined || byWork;
  const wholeRecords = useMemo(
    () =>
      sources === undefined || !wholeNeeded
        ? undefined
        : allocationMonthRecords({
            ...sources,
            grouping: undefined,
            show: view.show,
          }),
    [sources, view.show, wholeNeeded],
  );
  const records = useMemo(
    () =>
      // Only a table drawn from the sources offers a grouping.
      grouping === undefined || sources === undefined
        ? (wholeRecords ?? [])
        : allocationMonthRecords({ ...sources, grouping, show: view.show }),
    [sources, grouping, view.show, wholeRecords],
  );
  // Each whole row's marks, worked out once for both choices, and kept as the grouping changes
  // between none and by work.
  const wholeMarks = useMemo(
    () =>
      sources === undefined || wholeRecords === undefined
        ? undefined
        : new Map(
            wholeRecords.map((row) => [
              row,
              marksFrom(
                row,
                sources.teamMonths.months,
                currentMonth,
                view.show,
              ),
            ]),
          ),
    [sources, wholeRecords, currentMonth, view.show],
  );
  // Each row's marks, kept while the view changes otherwise. A row for one feature holds part of
  // someone's month, so it takes the marks of their whole row.
  const marks = useMemo(() => {
    if (sources === undefined || grouping === undefined)
      return wholeMarks ?? new Map<AllocationRow, ReadonlySet<LoadMark>>();
    if (byWork && wholeRecords !== undefined && wholeMarks !== undefined) {
      const ofPerson = new Map(
        wholeRecords.map((row) => [row.personId, wholeMarks.get(row)]),
      );
      return new Map(
        records.map((row) => [
          row,
          // Everyone with a row has a whole row too.
          ofPerson.get(row.personId) as ReadonlySet<LoadMark>,
        ]),
      );
    }
    return new Map(
      records.map((row) => [
        row,
        marksFrom(row, sources.teamMonths.months, currentMonth, view.show),
      ]),
    );
  }, [
    sources,
    records,
    grouping,
    byWork,
    wholeRecords,
    wholeMarks,
    currentMonth,
    view.show,
  ]);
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
    [table, allocates, months, currentMonth, entered, saving],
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
    const { draft } = viewedDraft(shown.draft, view.show);
    const months =
      draft === undefined
        ? shown.months
        : draft.action === "deleted"
          ? {}
          : draft.months;
    const live = draft && shown.months;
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
                draft={draft}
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
  return (
    <>
      <ReadsAllocatableWork allocates={allocates} />
      <MonthGrid
        what="the allocations"
        reads={[monthsRead, allocationsRead, chartRead]}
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
