// SPDX-License-Identifier: Apache-2.0

// A page under Mine: its maker's private table.

import {
  type List,
  type ClassAccess,
  type PrivatePage,
  privateViewTable,
} from "@fathom/shared";
import { useMemo } from "react";
import { Button, Loader, Stack } from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import type { AddedColumnSources } from "./added-columns.ts";
import { useDiscardQuestion } from "./discard-question.tsx";
import { ColumnModal, useColumnDialog } from "./column-editing.tsx";
import { useEffortConversions } from "./effort.ts";
import { focusSoon } from "./focus.ts";
import { focusWhereOpened } from "./details-focus.ts";
import { useLinkable, useLookupTexts } from "./linkable-reads.ts";
import { useTeamSources } from "./team-sources.ts";
import { linkableTables } from "./column-dialog.tsx";
import { listsQuery, liveLists } from "./lists.ts";
import { LoadProblem } from "./load-problem.tsx";
import { afterNote, useNoteEditing } from "./note-editing.tsx";
import { PageHeader } from "./page-header.tsx";
import {
  TableModeSwitch,
  type TableModeProps,
  useTimelineSwitch,
} from "./timeline-switch.tsx";
import { PageMenu } from "./page-menu.tsx";
import { panelMenuId } from "./panel-menu.tsx";
import { tablePageClasses } from "./page-styles.ts";
import {
  newPageColumnId,
  pagePlace,
  withPageColumns,
} from "./private-columns.ts";
import { newColumnTurnedOff, privatePageQuery } from "./private-pages.ts";
import { privateRowActions } from "./private-row-actions.ts";
import { privateRowPanel, privateRowTitleId } from "./private-row-panel.tsx";
import {
  privateFields,
  type PrivateRecord,
  privateTable,
} from "./private-table.ts";
import { planAddress } from "./projects.ts";
import { RecordGrid } from "./record-grid.tsx";
import {
  linkedRecords,
  useNavigateAway,
  useShowPerson,
} from "./record-links.ts";
import { useRemovalQuestion } from "./removal-question.tsx";
import { useSavedViews } from "./saved-views.tsx";
import { useSaving } from "./saving.ts";
import { changesOf, PageChanges } from "./saves-settled.ts";
import { useNarrow } from "./side-panel.tsx";
import { PrivateRing } from "./status-mark.tsx";
import { useSteady } from "./steady.ts";
import { TableTips } from "./table-tips.tsx";
import { TableReasonLine, useTurnedOff } from "./turned-off.tsx";
import type { View } from "./table-view.ts";
import type { ChangeView } from "./table-view-changes.ts";

// The table, its columns as fields, and their order, from the page's columns and the lists.
const tableOf = (
  pageId: string,
  page: Pick<PrivatePage, "name" | "key" | "columns" | "firstFieldId">,
  lists: readonly List[],
  sources: AddedColumnSources,
  onOpen: (row: PrivateRecord) => void,
) => ({
  table: privateTable({ pageId, page, lists, onOpen, ...sources }),
  fields: privateFields(page),
  order: page.columns.map(({ id }) => id),
  lists: [...lists],
  name: page.name,
  key: page.key,
});

export function PrivatePageScreen({
  pageId,
  access,
  view,
  onView,
  applied,
  onApply,
  mode,
  onMode,
  open,
  onOpen,
}: TableModeProps & {
  pageId: string;
  // The role's access, which decides the classes and tables a column may be given.
  access: ClassAccess;
  view: View;
  onView: ChangeView;
  // The row whose details are open, by Fathom's own ID.
  open: string | undefined;
  onOpen: (row: string | undefined) => void;
  // The saved view the view started from, as the address names it.
  applied: string | undefined;
  onApply: (view: View, id: string, replace?: boolean) => void;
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
  const planning = useTeamSources(head.data?.columns);
  const linkable = useLinkable(head.data?.columns);
  // A private page shows no drafts, so its lookups word records as they are live.
  const lookups = useLookupTexts(head.data?.columns, "live", {
    lists: lists.data,
    conversions: effort.conversions,
  });
  const narrow = useNarrow();
  const notes = useNoteEditing(privateRowTitleId);
  const question = useDiscardQuestion();
  const showPerson = useShowPerson();
  // Anything that leaves a note being changed asks first.
  const leave = (go: () => void, kept?: () => void) => {
    afterNote(notes, question.ask, go, kept);
  };
  const navigateAway = useNavigateAway(leave);
  const openRow = useSteady(({ id }: PrivateRecord) => {
    leave(() => {
      onOpen(id);
    });
  });
  const shown = useMemo(() => {
    if (
      head.data === undefined ||
      lists.data === undefined ||
      effort.loading ||
      planning.loading
    ) {
      return undefined;
    }
    const live = liveLists(lists.data);
    return tableOf(
      pageId,
      head.data,
      live,
      {
        linkable,
        conversions: effort.conversions,
        lookups,
        team: planning.team,
      },
      openRow,
    );
  }, [
    pageId,
    head.data,
    lists.data,
    linkable,
    lookups,
    effort.loading,
    effort.conversions,
    planning.loading,
    planning.team,
    openRow,
  ]);
  const has = (id: string) =>
    head.data?.columns.some((column) => column.id === id) === true;
  const views = useSavedViews({
    table: privateViewTable(pageId),
    within: query.queryKey,
    view,
    applied,
    mode,
    onApply,
    canShare: false,
    keys: { column: has, grouping: has },
  });
  const columnDialog = useColumnDialog();
  const changes = useSaving<PrivatePage>({
    queryKey: query.queryKey,
    removed: "Something on this page was removed.",
    blocked: question.asking || views.opened || columnDialog.opened,
  });
  const removal = useRemovalQuestion();
  const tableTimeline = useTimelineSwitch(mode);
  const fullOfColumns = useTurnedOff(
    newColumnTurnedOff(page.data),
    TableReasonLine,
  );
  const rows = page.data?.rows;
  if (
    rows === undefined ||
    shown === undefined ||
    effort.failed ||
    planning.failed
  ) {
    return lists.isError || effort.failed || planning.failed ? (
      <LoadProblem
        what="the page"
        onRetry={() => {
          void lists.refetch();
          effort.retry();
          planning.retry();
        }}
      />
    ) : (
      <Loader role="status" aria-label="Loading" />
    );
  }
  const { table, fields, order, lists: shownLists, name, key } = shown;
  const place = pagePlace(
    { id: pageId, nameColumn: table.nameColumn },
    linkableTables(access),
  );
  const openedRow = rows.find(({ id }) => id === open);
  // A row removed with its note open closes the note too.
  const note = notes.note(openedRow?.id);
  const rowActions = privateRowActions({
    pageId,
    place,
    columnDialog,
    permissions: access.permissions,
    changes,
    nameOf: table.nameOf,
    ask: removal.ask,
  });
  const actions: typeof rowActions = {
    ...rowActions,
    beforeRemoving: (row, go) => {
      if (notes.changingFor !== row.id) {
        go();
        return;
      }
      leave(go, () => {
        focusSoon(panelMenuId(row.id), privateRowTitleId);
      });
    },
  };
  const closeRow = () => {
    leave(() => {
      onOpen(undefined);
      focusWhereOpened(String(open), table.nameColumn);
    });
  };
  const showPersonHere = (id: string) => {
    leave(() => {
      showPerson(id);
    });
  };
  const panel =
    openedRow &&
    privateRowPanel({
      row: openedRow,
      table,
      columns: table.columnsFor(fields, shownLists, order, rows),
      units: view,
      narrow,
      linkedPageOf: linkedRecords({
        showRecord: (tab, id) => {
          navigateAway(planAddress(tab, id));
        },
        showPerson: showPersonHere,
        showHire: showPersonHere,
        showAt: navigateAway,
      }),
      onChange: (change, saving) => {
        actions.update(openedRow, change, saving);
      },
      onClose: closeRow,
      notes,
    });
  return (
    <PageChanges value={changesOf(query.queryKey)}>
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
          action={
            <>
              <Button
                id={newPageColumnId}
                {...fullOfColumns.control}
                onClick={() => {
                  columnDialog.open({ kind: "new" });
                }}
              >
                New column
              </Button>
              <PageMenu page={{ id: pageId, name, key }} />
            </>
          }
        />
        {fullOfColumns.line}
        <TableTips>
          <RecordGrid
            records={rows}
            table={table}
            fields={fields}
            order={order}
            lists={shownLists}
            canEdit
            canEditColumns
            actions={actions}
            panels={[panel, note].filter((one) => one !== undefined)}
            selected={open}
            closeSelected={closeRow}
            view={view}
            onView={onView}
            saved={views.saved}
            withDrafts={false}
            timeline={onMode && tableTimeline.timeline}
          />
        </TableTips>
        <ColumnModal<PrivatePage>
          state={columnDialog}
          place={place}
          fields={fields}
          order={order}
          lists={shownLists}
          saving={changes}
          access={access}
          withColumns={withPageColumns}
          newColumnButton={newPageColumnId}
        />
        {removal.dialog}
        {question.dialog}
        {views.dialogs}
      </Stack>
    </PageChanges>
  );
}
