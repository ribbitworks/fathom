// SPDX-License-Identifier: Apache-2.0

// Capacity's Features: features and activities as rows and months as columns, each cell naming who
// is allocated to the work that month and their share, then how far they fall short of its team
// size or go over it, grouped by feature team with its lead.

import {
  type Allocations,
  byKey,
  monthOf,
  type OrgChart,
  type OrgChartPerson,
  type ReleaseStream,
  type Show,
  type TeamMonths,
} from "@fathom/shared";
import { Text, VisuallyHidden } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useMemo, useState } from "react";
import styles from "./allocation-lines.module.css";
import { gapWords } from "./allocated-work.tsx";
import {
  AllocationLines,
  allocationsQuery,
  draftedWorkFields,
  linesInFile,
  MonthTotal,
  outsideTipWords,
} from "./allocation-months.tsx";
import { namedIn, sideOf, totalsSide } from "./allocation-rows.ts";
import type { CellChange } from "./cell-kinds.tsx";
import { changedValue, wasWords, besideLive } from "./draft-marks.ts";
import {
  featureTeamsQuery,
  type TeamAsShown,
  teamAsShown,
  teamPersonOf,
} from "./feature-teams.ts";
import { namedAsShown, personRenames, type Renamed } from "./capacity-names.ts";
import {
  type GridCounting,
  MonthGrid,
  type MonthGridProps,
  useViewMonths,
} from "./month-grid.tsx";
import { monthGridExport } from "./month-grid-export.ts";
import { count, tenths } from "./numbers.ts";
import { orgChartQuery } from "./org-chart.ts";
import { recordTableClasses } from "./page-styles.ts";
import { noRecordActions, type RecordTable } from "./record-table.ts";
import { releaseStreamsQuery } from "./releases.ts";
import { useSavedViews } from "./saved-views.tsx";
import {
  DraftedItem,
  EmptySide,
  FilledIn,
  marksIn,
  useDraftView,
} from "./status-mark.tsx";
import { DraftedValue } from "./drafted-value.tsx";
import { tipAttribute } from "./table-tips.tsx";
import { today } from "./today.ts";
import {
  gridMonthsAround,
  type GridRows,
  groupedByFeatureTeam,
  type HeadedTeam,
  monthGridTable,
  type MonthRow,
  peopleRows,
  teamMonthRecords,
  teamMonthsQuery,
} from "./team-months.tsx";
import { byProject, byRelease } from "./work-groupings.ts";
import {
  editableLines,
  holderChoices,
  monthTotals,
  withMonthEdits,
} from "./allocation-month-edits.tsx";
import { holderIdOf } from "./allocation-holders.ts";
import { useAllocatingMonth } from "./allocation-saving.ts";
import type { LineChoice } from "./month-lines-editor.tsx";
import { hireRows } from "./planned-hire-months.ts";
import {
  allocatedHolders,
  holderNames,
  monthGap,
  monthPeople,
  outsideWork,
  teamPeopleIn,
  type WorkRow,
  workMonthRecords,
} from "./work-rows.ts";

const workRows: GridRows<WorkRow> = {
  heading: "Work",
  one: "feature or activity",
  noun: "features and activities",
  countedAs: ({ id }) => id,
  outside: (row, month) => {
    const outside = outsideWork(row, month);
    if (outside === undefined) return undefined;
    const tip = outsideTipWords(outside);
    return { inFile: outside.words, spoken: tip, tip };
  },
};

// Features, then activities, every row in every month.
export const workCounting: GridCounting<WorkRow> = {
  kinds: { first: ["feature", "features"], second: ["activity", "activities"] },
  isSecond: ({ work }) => work.activity === true,
  inMonth: () => true,
};

// A work's month's last line: Short or Over against its team size, with both in its tip.
function GapLine({
  row,
  month,
  show,
}: {
  row: WorkRow;
  month: string;
  show: Show;
}) {
  const found = monthGap(row, month, sideOf(row), show);
  if (found === undefined) return null;
  const { label, figure, tip } = gapWords(found.gap, found.team, found.people);
  return (
    <div
      className={[styles.line, styles.total, styles.marked].join(" ")}
      {...{ [tipAttribute]: tip }}
    >
      <span>{label}</span>
      <span>{figure}</span>
      <VisuallyHidden>, {tip.toLowerCase()}</VisuallyHidden>
    </div>
  );
}

// A lead's name, as the chart names them for the Draft view, marked where a draft renames them.
function LeadName({
  name,
  renamed,
}: {
  name: string;
  renamed: Renamed | undefined;
}) {
  return renamed === undefined ? (
    name
  ) : (
    <DraftedValue draft={renamed.draft} fields={["name"]} named="Name">
      {name}
    </DraftedValue>
  );
}

// A team's lead as the Draft view shows it on the page's day, marked where a draft changes it or
// renames them.
function TeamLead({
  asShown,
  people,
  renames,
}: {
  asShown: TeamAsShown;
  people: readonly OrgChartPerson[];
  renames: ReadonlyMap<string, Renamed>;
}) {
  const show = useDraftView();
  const { team, leadChange } = asShown;
  const personOf = teamPersonOf(team, people);
  const changed = changedValue(leadChange?.draft, "leadId");
  const marked = marksIn(changed, show);
  const leadId = asShown.lead?.id;
  const lead = leadId === undefined ? undefined : personOf(leadId);
  const emptied = marked && lead === undefined;
  if (lead === undefined && !emptied) return null;
  const was = leadChange?.liveLeadId ?? null;
  const renamed = leadId === undefined ? undefined : renames.get(leadId);
  return (
    <>
      <span className={recordTableClasses.recordGroupFact}>
        Lead{" "}
        <DraftedItem
          draft={changed}
          was={wasWords(was === null ? "" : personOf(was).name)}
          emptied={emptied}
          from={leadChange?.from}
        >
          {lead === undefined ? (
            <EmptySide />
          ) : (
            <Text
              component="span"
              inherit
              {...(marked && besideLive(show) ? { fw: 600 } : {})}
            >
              {lead.hire?.shownId === undefined ? (
                <LeadName name={lead.name} renamed={renamed} />
              ) : (
                <FilledIn>{lead.name}</FilledIn>
              )}
            </Text>
          )}
        </DraftedItem>
      </span>
      {" · "}
    </>
  );
}

// After a team's name: its lead, and how many people are on its work in the current month.
function TeamFacts({
  asShown,
  chart,
  renames,
  people,
}: {
  asShown: TeamAsShown;
  chart: OrgChart;
  renames: ReadonlyMap<string, Renamed>;
  people: number;
}) {
  return (
    <Text component="span" fz="sm" c="dimmed">
      <TeamLead asShown={asShown} people={chart.people} renames={renames} />
      <span className={recordTableClasses.recordGroupFact}>
        {count(people)} {people === 1 ? "person" : "people"}
      </span>
    </Text>
  );
}

export function workMonthsTable({
  teamMonths,
  teams,
  holders,
  currentMonth,
  show,
  teamFacts,
  projects,
  streams,
}: {
  teamMonths: TeamMonths;
  // The feature teams as the Draft view shows them.
  teams: readonly HeadedTeam[];
  // Whoever the lines name, which the filter offers.
  holders: readonly { id: string; name: string }[];
  currentMonth: string;
  show: Show;
  // What each team's heading says after its name.
  teamFacts: (team: HeadedTeam) => ReactNode;
  // Each offers its grouping: the projects to a reader who reads them, and the release streams
  // once read, to one who reads features.
  projects?: Allocations["projects"];
  streams?: readonly ReleaseStream[] | undefined;
}): RecordTable<WorkRow, CellChange, CellChange> {
  return {
    ...monthGridTable<WorkRow>({
      rows: workRows,
      months: teamMonths.months,
      currentMonth,
      label: "Features by month",
      choices: holders,
      filter: {
        button: "People",
        label: "Allocated",
        none: "Nobody allocated",
      },
      content: (row, month) => (
        <AllocationLines
          lines={row.allocated.get(month) ?? []}
          month={month}
          currentMonth={currentMonth}
          allocatable={false}
          show={show}
          side={sideOf(row)}
          foot={<GapLine row={row} month={month} show={show} />}
        />
      ),
      inFile: linesInFile,
      readOnly: () => true,
      groupings: [
        groupedByFeatureTeam<WorkRow>({ teams }, teamFacts),
        ...(projects === undefined ? [] : [byProject(projects)]),
        ...(streams === undefined ? [] : [byRelease(streams, show)]),
      ],
    }),
    draftFields: draftedWorkFields,
    totals: {
      label: "Total, people",
      overall: "All work, people",
      cell: (rows, month) => (
        <MonthTotal>
          {tenths(
            rows.reduce(
              (total, row) =>
                total +
                monthPeople(row.allocated.get(month) ?? [], totalsSide(show)),
              0,
            ),
          )}
        </MonthTotal>
      ),
    },
  };
}

const readOnlyWorkActions = noRecordActions<WorkRow, CellChange, CellChange>();

export function CapacityFeatures({
  allocates = false,
  exportAccess,
  now,
  view,
  onView,
  applied,
  onApply,
  canShareViews,
  day,
  onDay,
  readsReleases = false,
}: MonthGridProps & {
  // Whether the reader allocates people, which each work's month offers.
  allocates?: boolean;
}) {
  const [range] = useState(() => gridMonthsAround(now));
  const viewMonths = useViewMonths({ day, now, range, onApply, onDay });
  const monthsRead = useQuery(teamMonthsQuery(range));
  const allocationsRead = useQuery(allocationsQuery);
  const chartRead = useQuery(orgChartQuery);
  const teamsRead = useQuery(featureTeamsQuery);
  const streamsRead = useQuery({
    ...releaseStreamsQuery,
    enabled: readsReleases,
  });
  const views = useSavedViews({
    table: "feature-assignments",
    within: allocationsQuery.queryKey,
    view,
    applied,
    onApply: viewMonths.onApply,
    canShare: canShareViews,
    time: viewMonths.time,
  });
  const teamMonths = monthsRead.data;
  const allocations = allocationsRead.data;
  const chart = chartRead.data;
  const teams = teamsRead.data;
  const streams = streamsRead.data?.streams;
  const currentMonth = monthOf(now);
  // The page keeps the day it opened on, but a change of lead given no day takes effect today.
  const clockDay = today();
  const { show } = view;
  const read = useMemo(() => {
    if (
      teamMonths === undefined ||
      allocations === undefined ||
      chart === undefined ||
      teams === undefined
    )
      return undefined;
    const teamsShown = teams.teams.flatMap(
      (team) => teamAsShown(team, show, now, clockDay) ?? [],
    );
    const renames = personRenames(teamMonths);
    const named = namedAsShown({ teamMonths, chart }, renames, show);
    // Everyone named as the view shows them, in lines, headings and the editor's choices alike.
    return {
      teamMonths: named.teamMonths,
      allocations: namedIn(allocations, show),
      names: holderNames(named.teamMonths, named.chart),
      renames,
      chart: named.chart,
      teamsShown,
      teams: teamsShown.map(({ team }) => team),
    };
  }, [teamMonths, allocations, chart, teams, show, now, clockDay]);
  const records = useMemo(
    () => (read === undefined ? [] : workMonthRecords({ ...read, show })),
    [read, show],
  );
  const table = useMemo(() => {
    if (read === undefined) return undefined;
    const teamsById = new Map(
      read.teamsShown.map((asShown) => [asShown.team.id, asShown]),
    );
    const byTeam = byKey(records, ({ group }) => group?.id ?? "");
    return workMonthsTable({
      teamMonths: read.teamMonths,
      teams: read.teams,
      holders: allocatedHolders(records, read.names),
      currentMonth,
      show,
      projects: read.allocations.projects,
      streams,
      teamFacts: (team) => (
        <TeamFacts
          // Every heading's team is among them.
          asShown={teamsById.get(team.id) as TeamAsShown}
          chart={read.chart}
          renames={read.renames}
          people={
            // A heading is drawn only over a team's rows.
            teamPeopleIn(byTeam.get(team.id) as WorkRow[], currentMonth, show)
              .size
          }
        />
      ),
    });
  }, [read, records, currentMonth, show, streams]);
  const allocateMonth = useAllocatingMonth();
  // A work's month edited in its cell, from the current month on, for those who allocate.
  const shownTable = useMemo(() => {
    if (table === undefined || read === undefined || !allocates) return table;
    const months = new Set(read.teamMonths.months);
    const holders = teamMonthRecords(
      read.teamMonths,
      hireRows(read.chart, read.teamMonths.months),
    );
    // Each month's choices, worked out once it's first edited.
    const choicesIn = new Map<string, LineChoice[]>();
    const choicesOf = (month: string) => {
      const found =
        choicesIn.get(month) ??
        holderChoices(
          holders,
          monthTotals(read.allocations.allocations, month),
          month,
        );
      choicesIn.set(month, found);
      return found;
    };
    // The rows draw lines only for the people and planned hires the holders list, and the choices
    // are the holders, so every key is one of theirs.
    const holderOf = (key: string) =>
      holders.find(({ personId }) => personId === key) as MonthRow;
    const monthEditsOf = (month: string) => ({
      name: (row: WorkRow) => row.work.name,
      // People may still be on work outside its span, to be taken off.
      allows: () => true,
      // Someone's line outside their employment can only be ended, as on People.
      lines: (row: WorkRow) =>
        editableLines(row, month).map((line) => ({
          ...line,
          endsOnly: peopleRows.outside(holderOf(line.key), month)?.tip,
        })),
      useChoices: () => choicesOf(month),
      subject: (row: WorkRow, key: string) => ({
        ...holderIdOf(holderOf(key)),
        ...(row.work.activity === true
          ? { activityId: row.work.id }
          : { featureId: row.work.id }),
      }),
      save: allocateMonth,
      adds: "Add person",
    });
    return {
      ...table,
      columnsFor: (...given: Parameters<typeof table.columnsFor>) =>
        table
          .columnsFor(...given)
          .map((column) =>
            months.has(column.key)
              ? withMonthEdits(
                  column,
                  column.key,
                  currentMonth,
                  show !== "live",
                  monthEditsOf(column.key),
                )
              : column,
          ),
    };
    // Saving reads the latest change's state when a month is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table, read, allocates, currentMonth, show]);
  const { dataClasses, seesHiringPlan, seesEmployment } = exportAccess;
  const exported = useMemo(
    () =>
      monthGridExport<WorkRow>(
        "capacity-features",
        { dataClasses, seesHiringPlan, seesEmployment },
        () =>
          allocations?.allocations.some(
            ({ plannedHireId }) => plannedHireId !== null,
          ) === true,
      ),
    [dataClasses, seesHiringPlan, seesEmployment, allocations],
  );
  return (
    <MonthGrid
      what="the allocations"
      counting={workCounting}
      exported={exported}
      reads={[monthsRead, allocationsRead, chartRead, teamsRead]}
      table={shownTable}
      records={records}
      actions={readOnlyWorkActions}
      canEdit={false}
      now={now}
      range={range}
      opening={viewMonths.opening}
      counted={viewMonths.counted}
      view={view}
      onView={onView}
      views={views}
    />
  );
}
