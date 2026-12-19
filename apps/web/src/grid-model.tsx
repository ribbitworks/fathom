// SPDX-License-Identifier: Apache-2.0

// The shared table's columns and records as the view and the Draft menu show them, and what the
// user's role may do with each record.

import { filesOpening } from "./files-opening.ts";
import { shortcutsFor } from "./menu-shortcuts.ts";
import {
  type DecidedKind,
  type Field,
  draftFilterKey,
  keyColumnKey,
  draftRemoves,
} from "@fathom/shared";
import { Menu } from "@mantine/core";
import { Fragment, type ReactNode, useMemo } from "react";
import {
  addedByDraft,
  type DraftSelection,
  decidable,
  mayDecide,
  noDrafts,
} from "./drafts.ts";
import {
  afterName,
  breaksDown,
  emptyValue,
  inOrder,
  inViewUnits,
  keyColumn,
  shown,
  takesFiles,
} from "./grid-columns.tsx";
import {
  changedIn,
  choiceRenamings,
  type Renaming,
  draftColumn,
  headingOnly,
  heldBack,
  isPending,
  liveName,
  readsOf,
  waitingName,
} from "./grid-drafts.ts";
import type { Row } from "./grid-places.ts";
import { liveLists, listsWithDraftsUndone } from "./lists.ts";
import {
  liveFields,
  recordsAsShown,
  shownSchema,
  withPrivateUndone,
} from "./live-records.ts";
import { recordTableClasses } from "./page-styles.ts";
import { CopyLinkItem } from "./record-key.tsx";
import { type MenuPlace, menuPlace } from "./menu-offer.ts";
import type {
  Column,
  DraftOf,
  GridDraft,
  GridRecord,
  RecordGridProps,
} from "./record-table.ts";
import { type GridTimeline, useTimelineAdding } from "./grid-timeline.tsx";

import {
  recordMark,
  tintsBeside,
  notYetLive,
  overPublished,
  besideLive,
} from "./draft-marks.ts";
import {
  type View,
  alwaysShowing,
  filtersBesideColumns,
  knownView,
  shownColumnsOf,
} from "./table-view.ts";
import { withoutFilters } from "./view-with.ts";

// A table given none of these keeps the same empty list from one drawing to the next, so its rows
// can tell it is unchanged.
const noApprovals: readonly DecidedKind[] = [];

const shortcuts = shortcutsFor(navigator.userAgent);

const withoutDraftFilter = (view: View): View =>
  withoutFilters(view, (key) => key !== draftFilterKey);

const nothing = () => undefined;

// A column only drafted to be added, as it is live: holding nothing, in its kind's empty value, even
// one worked out from live columns, such as a lookup, with no warning, facts or colour of its own.
const holdingNothing = <Rec extends GridRecord, Change>(
  column: Column<Rec, Change>,
): Column<Rec, Change> => ({
  ...column,
  value: () => emptyValue(column),
  content: nothing,
  liveContent: nothing,
  status: nothing,
  facts: nothing,
  colour: () => null,
});

export function gridProps<Rec extends GridRecord, Change, Request>({
  records: everyone,
  table,
  fields: draftedFields,
  order: tableOrder,
  lists,
  canEdit: mayEdit,
  canAdd = true,
  rowActions = true,
  canEditDrafts: mayEditDrafts = false,
  approves: mayApprove = noApprovals,
  decidedBy: givenDecidedBy,
  saving = false,
  canEditColumns,
  actions,
  view: given,
  onView,
  saved,
  opensAtColumn,
  linkedColumn,
  withDrafts = true,
  columnBorders = false,
  viewChoices,
  count,
  countNarrowed,
  hiddenRows,
  pageParts,
  pageFilter,
  underBar,
  above,
  noneBelow,
  body,
  timeline,
  ticks,
  selected,
  closeSelected,
}: RecordGridProps<Rec, Change, Request>) {
  const givenProps = {
    everyone,
    table,
    draftedFields,
    tableOrder,
    lists,
    mayEdit,
    canAdd,
    rowActions,
    mayEditDrafts,
    mayApprove,
    givenDecidedBy,
    saving,
    canEditColumns,
    actions,
    given,
    onView,
    saved,
    opensAtColumn,
    linkedColumn,
    withDrafts,
    columnBorders,
    viewChoices,
    count,
    countNarrowed,
    hiddenRows,
    pageParts,
    pageFilter,
    above,
    noneBelow,
    body,
    timeline,
    ticks,
    selected,
    closeSelected,
  };
  // The props as given, kept whole too, so the rows can tell when the table redraws for its own
  // state alone, but for what is under the bar, which no row shows.
  return { ...givenProps, underBar, givenProps };
}

const noRenamings: ReadonlyMap<string, Renaming> = new Map();

export type GridProps<Rec extends GridRecord, Change, Request> = ReturnType<
  typeof gridProps<Rec, Change, Request>
>;

export function useGridModel<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    GridProps<Rec, Change, Request>,
    | "everyone"
    | "table"
    | "draftedFields"
    | "tableOrder"
    | "lists"
    | "mayEdit"
    | "rowActions"
    | "mayEditDrafts"
    | "mayApprove"
    | "givenDecidedBy"
    | "given"
    | "withDrafts"
    | "onView"
    | "timeline"
  >,
) {
  const {
    everyone,
    table,
    draftedFields,
    tableOrder,
    lists,
    mayEdit,
    rowActions,
    mayEditDrafts,
    mayApprove,
    givenDecidedBy,
    given,
    withDrafts,
    onView,
    timeline,
  } = grid;
  // An address may ask for drafts of a table that has none.
  const asked = withDrafts
    ? given
    : { ...withoutDraftFilter(given), show: "both" as const };
  const applied = asked.show === "drafts";
  const { fields, lists: listsShown } = shownSchema(
    asked.show,
    draftedFields,
    lists,
  );
  const order = asked.order ?? tableOrder;
  // A table whose records have keys gets the Key column, made again only when they change.
  const { keyOf } = table;
  const madeKeyColumn = useMemo(
    () => keyOf && keyColumn<Rec, Change>(keyOf, everyone),
    [keyOf, everyone],
  );
  const withKey = (made: Column<Rec, Change>[]) =>
    madeKeyColumn === undefined
      ? made
      : afterName(made, ({ key }) => key === table.nameColumn, madeKeyColumn);
  // A view's order made before the Key column existed puts it after the name column too.
  const viewOrder = (named: readonly string[]) =>
    madeKeyColumn === undefined || named.includes(keyColumnKey)
      ? named
      : afterName(named, (key) => key === table.nameColumn, keyColumnKey);
  // Not every table starts its columns in the order it is given.
  const inViewOrder = (made: Column<Rec, Change>[]) =>
    asked.order === undefined ? made : inOrder(made, viewOrder(asked.order));
  // The columns with their lists as they are live, for the live records and each live row, so a
  // choice's drafted name is not shown as live.
  const listsLive = liveLists(lists);
  const liveColumns = inViewOrder(
    withKey(
      table.columnsFor(
        fields,
        listsLive,
        order,
        table.liveRecords(everyone),
        true,
      ),
    ),
  ).map((column) =>
    addedByDraft(column.field)
      ? holdingNothing(column)
      : inViewUnits(column, asked),
  );
  const liveColumnsByKey = new Map(
    liveColumns.map((column) => [column.key, column]),
  );
  // Both are made from the same fields, so every column has its live one.
  const liveColumn = (column: Column<Rec, Change>) =>
    liveColumnsByKey.get(column.key) as Column<Rec, Change>;

  const allColumns =
    asked.show === "live"
      ? liveColumns
      : inViewOrder(
          withKey(table.columnsFor(fields, listsShown, order, everyone)),
        ).map((column) => inViewUnits(column, asked));
  const knownAsked = knownView(
    asked,
    allColumns,
    filtersBesideColumns(draftColumn, table.barFilters),
    allColumns.filter(breaksDown),
  );
  // The name column, which opens each row's details, is never hidden.
  const known = alwaysShowing(knownAsked, table.nameColumn);
  // A hidden column still filters and sorts the rows.
  const columns = shownColumnsOf(known, allColumns);
  const { offers: offersTimeline, addItems } = useTimelineAdding({
    timeline,
    columns,
    view: given,
    onView,
    table,
  });
  // The live records alone are read only, since every change makes a draft they do not show, and
  // have no drafts to filter by.
  const liveOnly = known.show === "live";
  // Nor are rejected drafts shown with the drafts applied, so they are not filtered by either.
  const draftFilter = new Map(Object.entries(known.filters)).get(
    draftFilterKey,
  );
  let view = known;
  if (liveOnly) {
    view = withoutDraftFilter(known);
  } else if (applied && draftFilter?.any !== undefined) {
    view = {
      ...known,
      filters: {
        ...known.filters,
        [draftFilterKey]: {
          ...draftFilter,
          any: draftFilter.any.filter((state) => state !== "rejected"),
        },
      },
    };
  }
  const records = recordsAsShown(
    known.show,
    everyone,
    table.liveRecords,
    table.takenBackRecords,
  );
  // A record's own mark, in its row's slot, unless its draft only changes values the row shows,
  // each marked by its own dot, so the slot would only repeat them.
  const shownKeys = new Set(columns.flatMap(readsOf));
  const recordDraft = (draft: GridDraft | undefined) =>
    recordMark(draft, shownKeys);
  // Whether a draft marks its row and cells too, beyond the dot in its slot.
  const marksRows = table.slotMarksOnly !== true;
  // Each record as it is live, made from everyone, since a record's live form can depend on others,
  // such as its live manager's end date.
  const liveById = new Map(
    table.liveRecords(everyone).map((record) => [record.id, record]),
  );
  // Every record as everyone else sees it, made only while a private change stands over a published
  // draft, whose row needs it. Kept between draws, since working it out makes the records live
  // again; most tables have none. A table whose rows hold their live versions works out its own.
  const { liveRecords, sharedRecords } = table;
  const { sharedById, asOthersSee } = useMemo(() => {
    const overShared = everyone.filter(({ draft }) => overPublished(draft));
    if (overShared.length === 0) {
      return { sharedById: new Map<string, Rec>(), asOthersSee: [] };
    }
    if (sharedRecords !== undefined) {
      const shared = new Map(
        sharedRecords(overShared).map((record) => [record.id, record]),
      );
      return {
        sharedById: shared,
        asOthersSee: everyone.map((record) => shared.get(record.id) ?? record),
      };
    }
    const ids = new Set(overShared.map(({ id }) => id));
    const seen = withPrivateUndone(everyone, liveRecords);
    return {
      sharedById: new Map(
        seen.flatMap((record) =>
          ids.has(record.id) ? [[record.id, record] as const] : [],
        ),
      ),
      asOthersSee: seen,
    };
  }, [everyone, liveRecords, sharedRecords]);
  // The columns a published draft's row is drawn through: every record and list as everyone else
  // sees them, so the row names other records and choices the same way whichever have drafts.
  const sharedColumns = new Map(
    sharedById.size === 0
      ? []
      : inViewOrder(
          withKey(
            table.columnsFor(
              fields,
              listsWithDraftsUndone(
                listsShown,
                ({ unpublished }) => unpublished === true,
              ),
              order,
              asOthersSee,
            ),
          ),
        ).map((column) => [column.key, inViewUnits(column, asked)]),
  );
  // Asked for only by a published draft's row, so they are made whenever it is.
  const sharedColumn = (column: Column<Rec, Change>) =>
    sharedColumns.get(column.key) as Column<Rec, Change>;
  // Each record with a draft, as its draft has it, whatever the view: its marks are worked out from
  // it, so the Draft view decides how they show.
  const draftedById = new Map(
    everyone.flatMap((record) =>
      record.draft === undefined ? [] : [[record.id, record]],
    ),
  );
  const cellDraftsById = new Map(
    everyone.flatMap((record) =>
      record.cellDrafts === undefined ? [] : [[record.id, record.cellDrafts]],
    ),
  );
  // The drafts renaming choices, whatever the view, each marking the values holding its choice.
  const recordRenamings = table.renamings ?? noRenamings;
  const renamings = useMemo(
    (): ReadonlyMap<string, Renaming> =>
      new Map([...choiceRenamings(lists), ...recordRenamings]),
    [lists, recordRenamings],
  );
  const canEdit = mayEdit && !liveOnly;
  const canEditDrafts = mayEditDrafts !== false && !liveOnly;
  const editsDraftOf = (record: Rec) =>
    canEditDrafts &&
    (typeof mayEditDrafts === "function" ? mayEditDrafts(record) : true);
  const approves = liveOnly ? [] : mayApprove;
  const decidedBy = givenDecidedBy ?? { lists, fields: draftedFields };
  // Whether the user's role approves a record's draft, and those it decides with it.
  const approvesRecord = (record: Rec) =>
    mayDecide(approves, table.drafts([record.id]), decidedBy);
  const decidableRow = (record: Rec) =>
    table.decidable?.(record) ?? decidable(record);
  // The drafts that make a record's own draft, as approving or publishing it names them: on a table
  // whose rows stand for their parts' drafts too, the record's own alone.
  const ownSelectionOf = (record: Rec): DraftSelection => {
    const drafts = table.drafts([record.id]);
    return table.ownDraft === undefined
      ? drafts
      : {
          ...noDrafts(),
          records: drafts.records.filter(({ id }) => id === record.id),
        };
  };
  // The draft a record's menu discards, resubmits, approves or rejects, the drafts approving or
  // rejecting it decides, none on a row standing only for its parts' drafts, and whether it can be
  // decided now. On a table whose rows stand for their parts' drafts too, that is the record's own
  // draft alone, since its parts' drafts are decided where the parts are shown, unless the table's
  // menus decide more than the record's own.
  const menuDraftOf = (
    record: Rec,
  ): {
    draft: DraftOf<Rec> | undefined;
    selection: DraftSelection | undefined;
    decidable: boolean;
  } => {
    if (table.ownDraft === undefined) {
      return {
        draft: record.draft,
        selection: ownSelectionOf(record),
        decidable: decidableRow(record),
      };
    }
    const draft = table.ownDraft(record);
    if (table.menuDecides !== undefined) {
      return {
        draft,
        selection: table.drafts([record.id]),
        decidable: decidableRow(record),
      };
    }
    return {
      draft,
      selection: draft === undefined ? undefined : ownSelectionOf(record),
      decidable: decidable({ draft }),
    };
  };
  const ownDraftOf = (record: Rec) => menuDraftOf(record).draft;
  // Whether the user's role approves drafts selected. A private draft selects nothing to decide, which
  // no role is needed for, so one that approves nothing is turned away first.
  const approvesDrafts = (
    selection: DraftSelection | undefined,
  ): selection is DraftSelection =>
    approves.length > 0 &&
    selection !== undefined &&
    mayDecide(approves, selection, decidedBy);
  // What a record's menu offers the user's role to approve or reject, if anything.
  const decidedInMenu = (record: Rec): DraftSelection | undefined => {
    const { selection, decidable: now } = menuDraftOf(record);
    return now && approvesDrafts(selection) ? selection : undefined;
  };
  // Beside a column whose draft changes what its cells show, the column as it is live, to compare,
  // as a record's live row is shown under their draft. A draft that changes only the column's
  // heading, such as its name, shows the live name under the drafted one instead, since the cells
  // would be the same.
  const fieldsLive = new Map(
    liveFields(draftedFields).map((field) => [field.id, field]),
  );
  const liveCopies = new Map(
    columns.flatMap((column): [string, Column<Rec, Change>][] => {
      const draft = column.field?.draft;
      if (
        view.show !== "both" ||
        draft?.action !== "changed" ||
        draft.changed.every((key) => headingOnly.has(key))
      ) {
        return [];
      }
      // A column only changed by its draft is live.
      const live = fieldsLive.get(column.key) as Field;
      return [
        [
          column.key,
          {
            ...column,
            label: live.name,
            required: live.required,
            multiple: live.multiple,
            // The lists load apart from the records, so may not have caught up yet.
            choices:
              listsLive.find(({ id }) => id === live.listId)?.choices ?? [],
          },
        ],
      ];
    }),
  );
  const liveBeside = (column: Column<Rec, Change>) =>
    liveCopies.get(column.key);
  const renamedFrom = (column: Column<Rec, Change>) =>
    liveName(column, view.show);
  const renamedWaiting = (column: Column<Rec, Change>) =>
    waitingName(column, view.show);
  const besides = columns.filter((column) => liveCopies.has(column.key));
  // A record's value in a column as it is live, for the column's live copy: none for one only
  // drafted to be added, or for a new row.
  const liveCell = (record: Rec | undefined, column: Column<Rec, Change>) => {
    const draft = record?.draft as DraftOf<Rec> | undefined;
    if (record === undefined || notYetLive(draft)) return "";
    return shown(
      // Only changed columns have a live copy beside them.
      liveBeside(column) as Column<Rec, Change>,
      draft?.action === "changed" && changedIn(draft, column)
        ? column.live(draft, record)
        : column.value(record),
    );
  };
  // A column with a draft is tinted, as a row with one is, while drafts are shown beside live,
  // unless the draft is private, and one a draft removes is struck through.
  const columnTint = (column: Column<Rec, Change>) => {
    const draft = column.field?.draft;
    if (draft === undefined) return "";
    const tinted = besideLive(view.show) && tintsBeside(draft);
    return [
      tinted ? recordTableClasses.draftColumn : "",
      tinted && draft.state === "rejected"
        ? recordTableClasses.rejectedColumn
        : "",
      draftRemoves({ draft }) ? recordTableClasses.removedColumn : "",
    ].join(" ");
  };
  const copiesLinks =
    table.keyOf !== undefined || table.addressOf !== undefined;
  // The actions column, where a row can have a menu.
  const withActions =
    (canEdit && rowActions) ||
    canEditDrafts ||
    approves.length > 0 ||
    table.menuItems !== undefined ||
    table.showDetails !== undefined ||
    copiesLinks ||
    offersTimeline;
  // Whether the user may change a record, as they may the table's others, unless it is one they
  // may only view.
  const mayChange = (record: Rec) =>
    canEdit && table.readOnlyRecord?.(record) !== true;
  // A record's menu: approving or rejecting its draft, for Approvers, discarding it or removing the
  // record, for those who may change it, and whatever else the table offers, such as its details.
  const hasMenu = (record: Rec) =>
    !isPending(record) &&
    ((rowActions && mayChange(record)) ||
      (record.draft !== undefined &&
        approvesDrafts(menuDraftOf(record).selection)) ||
      decidesOwnDraft(record) ||
      ownItemsOf(record).length > 0);
  // On a table whose records are changed elsewhere, whether the user may discard or resubmit a
  // record's own draft from its menu.
  const decidesOwnDraft = (record: Rec) =>
    editsDraftOf(record) && ownDraftOf(record) !== undefined;
  // What else the table offers in a record's menu, keyed as one item among the menu's own.
  const tableItems = (record: Rec, focusBack: (() => void) | undefined) => {
    const items = table.menuItems?.(record, focusBack);
    return items ? <Fragment key="table-items">{items}</Fragment> : undefined;
  };
  // What a record's menu offers of the table's own: its details, from its row, then whatever else
  // the table offers.
  const ownItemsOf = (
    record: Rec,
    place: MenuPlace = "row",
    focusBack?: () => void,
  ): ReactNode[] => {
    const tables = [
      menuPlace(place).showsDetails &&
        table.showDetails !== undefined &&
        !isPending(record) && (
          <Menu.Item
            key="details"
            rightSection={<kbd>{shortcuts.details}</kbd>}
            onClick={() => {
              table.showDetails?.(record);
            }}
          >
            {table.showsAs ?? "Show details"}
          </Menu.Item>
        ),
      copiesLinks && (
        <CopyLinkItem
          key="copy-link"
          record={table.keyOf?.(record)}
          address={table.addressOf?.(record)}
        />
      ),
      tableItems(record, focusBack),
    ].filter(Boolean);
    // Adding a row to the timeline is set apart from what acts on the record.
    const adding =
      place === "row" && !isPending(record) ? addItems(record) : [];
    return [
      ...tables,
      ...(tables.length > 0 && adding.length > 0
        ? [<Menu.Divider key="timeline-divider" />]
        : []),
      ...adding,
    ];
  };
  // Whether a record's cells cannot be changed: by those who may only view it, while it is drafted
  // to be removed, until the draft is discarded, or while it is being added. Its own draft decides,
  // since the server refuses a change to a record whose removal was rejected too.
  const locked = (record: Rec) =>
    !mayChange(record) || heldBack(draftedById.get(record.id) ?? record);
  const defaultKind = table.kinds?.[0] ?? "";
  // The kind of record a row is, or adds.
  const rowKind = (row: Row<Rec>) =>
    row.newRow
      ? (row.newRow.kind ?? defaultKind)
      : (table.kindOf?.(row.record) ?? defaultKind);
  // Whether the user may add files to a record's Files cell from the table.
  const changesFiles = (record: Rec, column: Column<Rec, Change>) =>
    !locked(record) &&
    takesFiles(column, table.kindOf?.(record) ?? defaultKind, record);
  const opensFiles = filesOpening(table, changesFiles);
  return {
    fields,
    liveColumn,
    allColumns: allColumns.map(opensFiles),
    known,
    columns: columns.map(opensFiles),
    liveOnly,
    view,
    records,
    offersTimeline,
    recordDraft,
    marksRows,
    liveById,
    sharedById,
    // A table that works out its own waiting rows names in each exactly what the published draft
    // changes, so what it names marks a value even where the value leaves the change out.
    sharedNamesChanges: sharedRecords !== undefined,
    sharedColumn,
    draftedById,
    cellDraftsById,
    renamings,
    canEdit,
    approves,
    decidedBy,
    approvesRecord,
    decidableRow,
    ownDraftOf,
    ownSelectionOf,
    decidedInMenu,
    fieldsLive,
    liveBeside,
    renamedFrom,
    renamedWaiting,
    besides,
    liveCell,
    columnTint,
    withActions,
    mayChange,
    hasMenu,
    decidesOwnDraft,
    ownItemsOf,
    locked,
    changesFiles,
    defaultKind,
    rowKind,
  };
}

export type ModelGrid<Rec extends GridRecord, Change, Request> = GridProps<
  Rec,
  Change,
  Request
> &
  ReturnType<typeof useGridModel<Rec, Change, Request>> &
  Pick<GridTimeline<Rec>, "addAll">;
