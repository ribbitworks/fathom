// SPDX-License-Identifier: Apache-2.0

// Capacity's Features: features and activities as rows and months as columns, each cell naming who
// is allocated to the work that month and their share, then how far they fall short of its team
// size or go over it, grouped by feature team with its lead. Read only.

import { byKey, monthOf, type Show, type TeamMonths } from "@fathom/shared";
import { Text, VisuallyHidden } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useMemo, useState } from "react";
import styles from "./allocation-lines.module.css";
import { draftedWorkPhrase } from "./allocation-draft-words.ts";
import { AllocationLines, allocationsQuery } from "./allocation-months.tsx";
import {
  type DraftedWork,
  namedIn,
  sideOf,
  totalsSide,
} from "./allocation-rows.ts";
import type { CellChange } from "./cell-kinds.tsx";
import { joiner } from "./exports.ts";
import { featureTeamsQuery } from "./feature-teams.ts";
import {
  type GridCounting,
  MonthGrid,
  type MonthGridProps,
  useViewMonths,
} from "./month-grid.tsx";
import { monthGridExport } from "./month-grid-export.ts";
import { decimalTo } from "./numbers.ts";
import { orgChartQuery } from "./org-chart.ts";
import { recordTableClasses } from "./page-styles.ts";
import { noRecordActions, type RecordTable } from "./record-table.ts";
import { useSavedViews } from "./saved-views.tsx";
import { tipAttribute } from "./table-tips.tsx";
import {
  gridMonthsAround,
  type GridRows,
  groupedByFeatureTeam,
  monthGridTable,
  teamMonthsQuery,
} from "./team-months.tsx";
import {
  holderNames,
  monthGap,
  monthPeople,
  teamPeopleIn,
  type WorkRow,
  workMonthRecords,
} from "./work-rows.ts";

const outsideSpan = "Outside its span";

const workRows: GridRows<WorkRow> = {
  heading: "Work",
  one: "feature or activity",
  noun: "features and activities",
  countedAs: ({ id }) => id,
  outside: outsideSpan,
  outsideWhy: () => outsideSpan,
};

// Features, then activities, every row in every month.
export const workCounting: GridCounting<WorkRow> = {
  kinds: { first: ["feature", "features"], second: ["activity", "activities"] },
  isSecond: ({ work }) => work.activity === true,
  inMonth: () => true,
};

const tenths = (value: number) => decimalTo(value, 1);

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
  const { gap, team, people } = found;
  const tip = `Team size ${tenths(team)}, ${tenths(people)} allocated`;
  return (
    <div
      className={[styles.line, styles.total, styles.marked].join(" ")}
      {...{ [tipAttribute]: tip }}
    >
      {"short" in gap ? (
        <>
          <span>Short</span>
          <span>{`−${tenths(gap.short)}`}</span>
        </>
      ) : (
        <>
          <span>Over</span>
          <span>{`+${tenths(gap.over)}`}</span>
        </>
      )}
      <VisuallyHidden>, {tip.toLowerCase()}</VisuallyHidden>
    </div>
  );
}

// After a team's name: its lead, and how many people are on its work in the current month.
function TeamFacts({
  lead,
  people,
}: {
  lead: string | undefined;
  people: number;
}) {
  return (
    <Text component="span" fz="sm" c="dimmed">
      {lead !== undefined && (
        <>
          <span className={recordTableClasses.recordGroupFact}>
            Lead {lead}
          </span>
          {" · "}
        </>
      )}
      <span className={recordTableClasses.recordGroupFact}>
        {people} {people === 1 ? "person" : "people"}
      </span>
    </Text>
  );
}

export function workMonthsTable({
  teamMonths,
  holders,
  currentMonth,
  show,
  teamFacts,
}: {
  teamMonths: TeamMonths;
  // Everyone the lines may name, by ID, which the filter offers.
  holders: ReadonlyMap<string, string>;
  currentMonth: string;
  show: Show;
  // What each team's heading says after its name.
  teamFacts: (team: TeamMonths["teams"][number]) => ReactNode;
}): RecordTable<WorkRow, CellChange, CellChange> {
  return {
    ...monthGridTable<WorkRow>({
      rows: workRows,
      months: teamMonths.months,
      currentMonth,
      label: "Features by month",
      choices: [...holders].map(([id, name]) => ({ id, name })),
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
      // Each person with their share, less those a draft takes off, which the cell strikes through.
      inFile: (row, month) =>
        row.allocated
          .get(month)
          ?.filter(
            ({ drafted, shownLive }) =>
              drafted !== "removed" || shownLive === true,
          )
          .map(({ name, percentage }) => `${name} ${String(percentage)}%`)
          .join(joiner) ?? "",
      readOnly: () => true,
      groupings: [groupedByFeatureTeam<WorkRow>(teamMonths, teamFacts)],
    }),
    draftFields: (row) =>
      // Only a drafted row has a draft to say.
      (row.draftedWork as readonly DraftedWork[]).map((drafted) => ({
        key: drafted.key,
        field: { field: drafted.key, oldValue: null, newValue: null },
        phrase: draftedWorkPhrase(drafted),
      })),
    totals: {
      label: "Total, people",
      overall: "All work, people",
      cell: (rows, month) =>
        tenths(
          rows.reduce(
            (total, row) =>
              total +
              monthPeople(row.allocated.get(month) ?? [], totalsSide(show)),
            0,
          ),
        ),
    },
  };
}

const readOnlyWorkActions = noRecordActions<WorkRow, CellChange, CellChange>();

export function CapacityFeatures({
  exportAccess,
  now,
  view,
  onView,
  applied,
  onApply,
  canShareViews,
  day,
  onDay,
}: MonthGridProps) {
  const [range] = useState(() => gridMonthsAround(now));
  const viewMonths = useViewMonths({ day, now, range, onApply, onDay });
  const monthsRead = useQuery(teamMonthsQuery(range));
  const allocationsRead = useQuery(allocationsQuery);
  const chartRead = useQuery(orgChartQuery);
  const teamsRead = useQuery(featureTeamsQuery);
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
  const currentMonth = monthOf(now);
  const { show } = view;
  const read = useMemo(
    () =>
      teamMonths === undefined ||
      allocations === undefined ||
      chart === undefined ||
      teams === undefined
        ? undefined
        : {
            teamMonths,
            allocations: namedIn(allocations, show),
            chart,
            teams,
          },
    [teamMonths, allocations, chart, teams, show],
  );
  const records = useMemo(
    () => (read === undefined ? [] : workMonthRecords({ ...read, show })),
    [read, show],
  );
  const table = useMemo(() => {
    if (read === undefined) return undefined;
    const holders = holderNames(read.teamMonths, read.chart);
    const leads = new Map(
      read.teams.teams.map(({ id, leadId }) => [
        id,
        leadId === null ? undefined : holders.get(leadId),
      ]),
    );
    const byTeam = byKey(records, ({ group }) => group?.id ?? "");
    return workMonthsTable({
      teamMonths: read.teamMonths,
      holders,
      currentMonth,
      show,
      teamFacts: (team) => (
        <TeamFacts
          lead={leads.get(team.id)}
          people={teamPeopleIn(byTeam.get(team.id) ?? [], currentMonth).size}
        />
      ),
    });
  }, [read, records, currentMonth, show]);
  const { dataClasses, seesHiringPlan } = exportAccess;
  const exported = useMemo(
    () =>
      monthGridExport<WorkRow>(
        "capacity-features",
        { dataClasses, seesHiringPlan },
        () =>
          allocations?.allocations.some(
            ({ plannedHireId }) => plannedHireId !== null,
          ) === true,
      ),
    [dataClasses, seesHiringPlan, allocations],
  );
  return (
    <MonthGrid
      what="the allocations"
      counting={workCounting}
      exported={exported}
      reads={[monthsRead, allocationsRead, chartRead, teamsRead]}
      table={table}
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
