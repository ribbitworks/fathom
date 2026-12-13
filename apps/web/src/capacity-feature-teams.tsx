// SPDX-License-Identifier: Apache-2.0

// Capacity's Feature teams: people as rows and months as columns, each cell holding the feature
// teams someone is on that month, worked out from their allocations, so read only.

import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  MonthGrid,
  type MonthGridProps,
  useViewMonths,
} from "./month-grid.tsx";
import { monthGridExport } from "./month-grid-export.ts";
import { orgChartQuery } from "./org-chart.ts";
import { hireRows, monthManagers } from "./planned-hire-months.ts";
import { useSavedViews } from "./saved-views.tsx";
import { activeGrouping } from "./table-view.ts";
import {
  gridMonthsAround,
  groupedTeamMonthRecords,
  readOnlyMonthActions,
  teamMonthsQuery,
  teamMonthsTable,
} from "./team-months.tsx";

export function CapacityFeatureTeams({
  byManager,
  exportAccess,
  seesHires,
  now,
  view,
  onView,
  applied,
  onApply,
  canShareViews,
  day,
  onDay,
}: MonthGridProps & {
  // Whether the reader sees planned hires, each a row of its own.
  seesHires: boolean;
}) {
  const [range] = useState(() => gridMonthsAround(now));
  const months = useViewMonths({ day, now, range, onApply, onDay });
  const read = teamMonthsQuery(range);
  const query = useQuery(read);
  const views = useSavedViews({
    table: "feature-assignments",
    within: read.queryKey,
    view,
    applied,
    onApply: months.onApply,
    canShare: canShareViews,
    time: months.time,
  });
  const chartRead = useQuery({ ...orgChartQuery, enabled: seesHires });
  const { data } = query;
  const chart = chartRead.data;
  const loaded = data !== undefined && (!seesHires || chart !== undefined);
  const table = useMemo(
    () =>
      !loaded
        ? undefined
        : teamMonthsTable(
            data,
            now,
            byManager ? monthManagers(data, chart) : undefined,
          ),
    [loaded, data, chart, now, byManager],
  );
  const grouping = activeGrouping(view, table?.groupings)?.key;
  const records = useMemo(
    () =>
      !loaded
        ? []
        : groupedTeamMonthRecords(
            data,
            grouping,
            chart === undefined ? [] : hireRows(chart, data.months),
          ),
    [loaded, data, chart, grouping],
  );
  const { dataClasses, seesHiringPlan } = exportAccess;
  const exported = useMemo(
    () => monthGridExport("feature-teams", { dataClasses, seesHiringPlan }),
    [dataClasses, seesHiringPlan],
  );
  return (
    <MonthGrid
      what="the feature teams"
      exported={exported}
      reads={[query, chartRead]}
      table={table}
      records={records}
      actions={readOnlyMonthActions}
      canEdit={false}
      now={now}
      range={range}
      opening={months.opening}
      counted={months.counted}
      view={view}
      onView={onView}
      views={views}
    />
  );
}
