// SPDX-License-Identifier: Apache-2.0

// The Data classes page: the class of each built-in detail, People's added column and list, on the
// shared table, each item's details beside it, and changing a class from its menu.

import type { ClassAccess, Tier } from "@fathom/shared";
import { Loader, Stack } from "@mantine/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import {
  moveColumnClass,
  moveFieldClass,
  moveListClass,
} from "./data-classes.ts";
import {
  changeClassOffer,
  classPlaceOf,
  classColumnOrder,
  classColumns,
  classRows,
  type ClassRow,
  dataClassesTable,
} from "./data-classes-table.tsx";
import { ReasonedItem } from "./draft-details.tsx";
import { listRefusal, listsQuery } from "./lists.ts";
import { LiveRecordGrid } from "./live-record-grid.tsx";
import { focusSoon } from "./focus.ts";
import { LoadProblem } from "./load-problem.tsx";
import {
  MoveClassModal,
  type MoveSubject,
  useClassMove,
} from "./move-class-dialog.tsx";
import { PageHeader } from "./page-header.tsx";
import { LiveRecordPanel, PanelButtons } from "./record-details.tsx";
import classes from "./pages.module.css";
import { peopleColumnsQuery, peopleQuery } from "./people.ts";
import { useSavedViews } from "./saved-views.tsx";
import { ShowOnLink } from "./show-on-link.tsx";
import { sessionQuery } from "./session.ts";
import { useNarrow } from "./side-panel.tsx";
import type { View } from "./table-view.ts";
import { ReasonedButton } from "./turned-off.tsx";

const viewsWithin = ["data-classes"];
const classPanelId = "data-class-panel";
const classPanelTitleId = `${classPanelId}-title`;
const classButtonId = `${classPanelId}-change-class`;

export function DataClassesPage({
  access,
  view,
  onView,
  applied,
  onApply,
  canShareViews,
  open,
  onOpen,
}: {
  access: ClassAccess;
  view: View;
  onView: (view: View, replace?: boolean) => void;
  // The saved view the view started from, as the address names it.
  applied: string | undefined;
  onApply: (view: View, id: string, replace?: boolean) => void;
  canShareViews: boolean;
  // The item whose details are shown beside the table, by its identifier.
  open: string | undefined;
  onOpen: (id: string | undefined) => void;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const classMove = useClassMove();
  const narrow = useNarrow();
  const seesColumns = access.permissions.includes("people:view");
  const seesLists = access.permissions.includes("configuration:view");
  const readsLists = seesColumns || seesLists;
  const columnsRead = useQuery({ ...peopleColumnsQuery, enabled: seesColumns });
  // A choice column takes its list's class, so the columns wait for the lists, which every role
  // seeing people reads.
  const lists = useQuery({ ...listsQuery, enabled: readsLists });
  const views = useSavedViews({
    table: "data-classes",
    within: viewsWithin,
    view,
    applied,
    onApply,
    canShare: canShareViews,
    blocked: classMove.opened,
  });
  const reading =
    (seesColumns && columnsRead.isPending) || (readsLists && lists.isPending);
  const allLists = lists.data ?? [];
  const rows = classRows({
    dataClasses: access.dataClasses,
    fields: lists.isSuccess ? (columnsRead.data?.fields ?? []) : [],
    lists: allLists,
    listsShown: seesLists,
  });

  // A changed class shows at once, then People, the Lists page and this page reload, since every
  // column drawing on a list takes its class.
  const changed = (
    update: () => void,
    ...queryKeys: (readonly unknown[])[]
  ) => {
    update();
    for (const queryKey of queryKeys) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };

  const subjectOf = ({
    item,
    name,
    visibility: from,
  }: ClassRow): MoveSubject => {
    switch (item.kind) {
      case "detail":
        return {
          name,
          from,
          move: async (to) => {
            await moveFieldClass(item.field, to);
            return null;
          },
          moved: () => {
            void queryClient
              .invalidateQueries({ queryKey: sessionQuery.queryKey })
              .then(() => router.invalidate());
          },
        };
      case "column":
        return {
          name,
          from,
          move: (to: Tier) => moveColumnClass(item.field.id, to),
          moved: (visibility: Tier) => {
            changed(() => {
              queryClient.setQueryData(
                peopleColumnsQuery.queryKey,
                (read) =>
                  read && {
                    ...read,
                    fields: read.fields.map((other) =>
                      other.id === item.field.id
                        ? { ...other, visibility }
                        : other,
                    ),
                  },
              );
            }, peopleQuery.queryKey);
          },
        };
      case "list":
        return {
          name,
          from,
          move: (to) => moveListClass(item.list.id, to),
          moved: (visibility) => {
            changed(
              () => {
                queryClient.setQueryData(listsQuery.queryKey, (read) =>
                  read?.map((other) =>
                    other.id === item.list.id
                      ? { ...other, visibility }
                      : other,
                  ),
                );
              },
              listsQuery.queryKey,
              peopleQuery.queryKey,
            );
          },
          refusal: listRefusal(item.list),
        };
    }
  };

  const menuItems = (row: ClassRow, afterItem: (() => void) | undefined) => {
    const offer = changeClassOffer(
      row,
      access.permissions,
      afterItem !== undefined,
    );
    if (offer === undefined) return undefined;
    return (
      <ReasonedItem
        reason={offer.reason}
        describedBy={offer.describedBy}
        onClick={() => {
          // From a panel's menu, focus stays in the panel, on its title, since the item is gone.
          classMove.open(
            subjectOf(row),
            afterItem ??
              (() => {
                focusSoon(classPanelTitleId);
              }),
          );
        }}
      >
        Change class…
      </ReasonedItem>
    );
  };
  const table = dataClassesTable({ onOpen, menuItems });
  const details = (row: ClassRow, onClose: () => void) => {
    const showOn = classPlaceOf(row);
    // The panel has no line saying who holds the item, so the reason is spelt out.
    const offer = changeClassOffer(row, access.permissions, false);
    return {
      key: "data-class",
      id: classPanelId,
      name: "the item's details",
      node: (
        <LiveRecordPanel
          key={row.id}
          id={classPanelId}
          record={row}
          columns={classColumns(rows)}
          recordKey={table.keyOf?.(row)}
          narrow={narrow}
          onClose={onClose}
        >
          {offer && (
            <PanelButtons>
              <ReasonedButton
                id={classButtonId}
                reason={offer.reason}
                variant="default"
                onClick={() => {
                  classMove.open(subjectOf(row), () => {
                    focusSoon(classButtonId);
                  });
                }}
              >
                Change class…
              </ReasonedButton>
            </PanelButtons>
          )}
          {showOn && <ShowOnLink place={showOn} access={access} />}
        </LiveRecordPanel>
      ),
    };
  };

  return (
    <Stack gap="md" className={classes.tablePage}>
      <PageHeader title="Data classes" />
      {reading ? (
        <Loader role="status" aria-label="Loading" />
      ) : (
        <LiveRecordGrid
          records={rows}
          table={table}
          order={classColumnOrder}
          view={view}
          onView={onView}
          saved={views.saved}
          open={open}
          onOpen={onOpen}
          details={details}
        />
      )}
      {seesColumns && (columnsRead.isError || lists.isError) && (
        <LoadProblem
          what="the columns"
          onRetry={() => {
            void columnsRead.refetch();
            void lists.refetch();
          }}
        />
      )}
      {seesLists && lists.isError && (
        <LoadProblem what="the lists" onRetry={() => void lists.refetch()} />
      )}
      {views.dialogs}
      <MoveClassModal
        moving={classMove.dialog}
        opened={classMove.opened}
        permissions={access.permissions}
        onClose={classMove.close}
        returnFocus={classMove.returnFocus}
      />
    </Stack>
  );
}
