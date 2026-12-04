// SPDX-License-Identifier: Apache-2.0

// A page under Mine: its maker's private table.

import type { List, PrivatePage } from "@fathom/shared";
import { useMemo } from "react";
import { Loader, Stack } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import type { AddedColumnSources } from "./added-columns.ts";
import { useEffortConversions } from "./effort.ts";
import { linkablePeople } from "./linkable-records.ts";
import { listsQuery, liveLists } from "./lists.ts";
import { LoadProblem } from "./load-problem.tsx";
import { PageHeader } from "./page-header.tsx";
import {
  TableModeSwitch,
  type TableModeProps,
  useTimelineSwitch,
} from "./timeline-switch.tsx";
import { PageMenu } from "./page-menu.tsx";
import { tablePageClasses } from "./page-styles.ts";
import { peopleQuery, useLinkedFeatures } from "./people.ts";
import { privatePageQuery } from "./private-pages.ts";
import { privateRowActions } from "./private-row-actions.ts";
import { privateFields, privateTable } from "./private-table.ts";
import { RecordGrid } from "./record-grid.tsx";
import { useRemovalQuestion } from "./removal-question.tsx";
import { useSaving } from "./saving.ts";
import { PrivateRing } from "./status-mark.tsx";
import { TableTips } from "./table-tips.tsx";
import { today } from "./today.ts";
import type { View } from "./table-view.ts";
import type { ChangeView } from "./table-controls.tsx";

// The table, its columns as fields, and their order, from the page's columns and the lists.
const tableOf = (
  page: Pick<PrivatePage, "name" | "key" | "columns" | "firstFieldId">,
  lists: readonly List[],
  sources: AddedColumnSources,
) => ({
  table: privateTable({ page, lists, ...sources }),
  fields: privateFields(page),
  order: page.columns.map(({ id }) => id),
  lists: [...lists],
  name: page.name,
  key: page.key,
});

export function PrivatePageScreen({
  pageId,
  view,
  onView,
  mode,
  onMode,
}: TableModeProps & {
  pageId: string;
  view: View;
  onView: ChangeView;
}) {
  const query = privatePageQuery(pageId);
  const page = useQuery(query);
  const lists = useQuery(listsQuery);
  // The page's name and columns, kept the same while the rows change, so the table is made again
  // only when they or the lists change, and a new row being typed in keeps its place.
  const head = useQuery({
    ...query,
    select: ({ name, key, columns, firstFieldId }) => ({
      name,
      key,
      columns,
      firstFieldId,
    }),
  });
  const effort = useEffortConversions(head.data?.columns);
  // The tables the page's Record columns link to.
  const linked = new Set(
    head.data?.columns.map(({ linkedTable }) => linkedTable),
  );
  const features = useLinkedFeatures(
    Array.from(linked, (linkedTable) => ({ linkedTable })),
  );
  const people = useQuery({
    ...peopleQuery,
    enabled: linked.has("people"),
  }).data?.people;
  const shown = useMemo(() => {
    if (head.data === undefined || lists.data === undefined || effort.loading) {
      return undefined;
    }
    const live = liveLists(lists.data);
    return tableOf(head.data, live, {
      linkable: {
        features,
        people: linkablePeople(people ?? [], live, today()),
      },
      conversions: effort.conversions,
    });
  }, [
    head.data,
    lists.data,
    features,
    people,
    effort.loading,
    effort.conversions,
  ]);
  const changes = useSaving<PrivatePage>({
    queryKey: query.queryKey,
    removed: "Something on this page was removed.",
    blocked: false,
  });
  const removal = useRemovalQuestion();
  const tableTimeline = useTimelineSwitch(mode);
  const rows = page.data?.rows;
  if (rows === undefined || shown === undefined || effort.failed) {
    return lists.isError || effort.failed ? (
      <LoadProblem
        what="the page"
        onRetry={() => {
          void lists.refetch();
          effort.retry();
        }}
      />
    ) : (
      <Loader role="status" aria-label="Loading" />
    );
  }
  const { table, fields, order, lists: shownLists, name, key } = shown;
  return (
    <Stack gap="md" className={tablePageClasses.tablePage}>
      <PageHeader
        title={name}
        mark={<PrivateRing spoken />}
        beside={
          onMode && (
            <TableModeSwitch
              offered={tableTimeline.offered}
              mode={mode}
              onMode={onMode}
            />
          )
        }
        action={<PageMenu page={{ id: pageId, name, key }} />}
      />
      <TableTips>
        <RecordGrid
          records={rows}
          table={table}
          fields={fields}
          order={order}
          lists={shownLists}
          canEdit
          canEditColumns
          actions={privateRowActions({
            pageId,
            changes,
            nameOf: table.nameOf,
            ask: removal.ask,
          })}
          view={view}
          onView={onView}
          withDrafts={false}
          timeline={onMode && tableTimeline.timeline}
        />
      </TableTips>
      {removal.dialog}
    </Stack>
  );
}
