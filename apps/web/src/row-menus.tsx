// SPDX-License-Identifier: Apache-2.0

// A row's menu in the shared table, from its ⋯ buttons or a right-click, the controls over its Name
// cell, and the same menu's items for the ⋯ in the record's details panel.

import { type Asking, draftKeysOf } from "@fathom/shared";
import { Menu } from "@mantine/core";
import { Fragment, type MouseEvent, type ReactNode } from "react";
import {
  MenuAtPoint,
  clickedPoint,
  closesOnBlankClick,
  noPoint,
} from "./app-menu.tsx";
import {
  approveTurnedOff,
  draftLines,
  MenuDraftLines,
  MenuTitle,
  ReasonedItem,
  SubmitItem,
  UnpublishedNote,
} from "./draft-details.tsx";
import { type DraftSelection, draftTotal } from "./drafts.ts";
import { kindOf } from "./grid-columns.tsx";
import { isPending, ownChanges } from "./grid-drafts.ts";
import type { SavingGrid } from "./grid-saving.ts";
import type { MoreButtonPlace, NewRow, Row } from "./grid-places.ts";
import type { AfterDiscardAsked } from "./discard-draft.tsx";
import type { PublishDraft } from "./publish-draft.tsx";
import {
  type MenuPlace,
  menuPlace,
  offersAny,
  offersOwn,
  recordMenuOffer,
} from "./menu-offer.ts";
import type { Column, DraftOf, GridRecord } from "./record-table.ts";
import { MoreButton, RowControls, actionsFor } from "./row-controls.tsx";
import { focusSoon } from "./focus.ts";
import { besideOnTimeline } from "./timeline-row-name.tsx";
import { focusRecordCell } from "./grid-row.tsx";
import { panelMenuId } from "./panel-menu.tsx";
import { discardWords, discardRemoves } from "./draft-marks.ts";
import { removingColour } from "./theme.ts";

// A table's own item in a record's menu, by its words and what it does to the record, given where
// focus goes once it has acted, or left out where it does nothing; turned off, with why under it,
// while it has a reason, and red where it removes or deactivates, as Remove is.
type OwnItem<Rec> =
  ((record: Rec, focusBack: (() => void) | undefined) => void) | undefined;

interface OwnItemLook {
  reason?: string | undefined;
  takesAway?: boolean | undefined;
}

// A column's name inside a menu item's words: as typed for a column someone added, and in the menu's
// sentence case for one Fathom names, such as Open link beside Copy link.
const inMenuWords = ({ field, label }: Pick<Column<GridRecord>, "field" | "label">) =>
  field !== undefined
    ? label
    : `${label.charAt(0).toLocaleLowerCase()}${label.slice(1)}`;

function menuItem<Rec extends GridRecord>(
  label: string,
  onClick: OwnItem<Rec>,
  { reason, takesAway = false }: OwnItemLook,
  record: Rec,
  focusBack: (() => void) | undefined,
): ReactNode {
  return (
    onClick !== undefined && (
      <ReasonedItem
        reason={reason}
        {...(takesAway ? { color: removingColour } : {})}
        onClick={() => {
          onClick(record, focusBack);
        }}
      >
        {label}
      </ReasonedItem>
    )
  );
}

export const recordMenu =
  <Rec extends GridRecord>(
    items: readonly (readonly [string, OwnItem<Rec>, OwnItemLook?])[],
  ) =>
  (record: Rec, focusBack?: () => void): ReactNode =>
    !isPending(record) &&
    items.map(([label, onClick, look = {}]) => (
      <Fragment key={label}>
        {menuItem(label, onClick, look, record, focusBack)}
      </Fragment>
    ));

// Names whose draft it is where it isn't the record's own, such as a release's on a cycle's row.
export const draftItemLabel = (verb: string, of: string | undefined) => {
  const draft = of === undefined ? "draft" : `${of}'s draft`;
  return `${verb} ${draft}…`;
};

// Approving and rejecting a draft from a menu, Approve turned off where only another approver may
// approve it, or while the draft waits for another.
export function DecideItems({
  approve,
  reject,
  othersApprove,
  waits = false,
  onDecide,
}: {
  approve: string;
  reject: string;
  othersApprove: boolean;
  waits?: boolean | undefined;
  onDecide: (asking: Asking) => void;
}) {
  return (
    <>
      <ReasonedItem
        reason={approveTurnedOff({ waits, othersApprove })}
        onClick={() => {
          onDecide("approve");
        }}
      >
        {approve}
      </ReasonedItem>
      <Menu.Item
        onClick={() => {
          onDecide("reject");
        }}
      >
        {reject}
      </Menu.Item>
    </>
  );
}

// A menu's items, worked out only once it opens, since every row in view has a menu.
const OpenedItems = ({ items }: { items: () => ReactNode }) => items();

export function rowMenus<Rec extends GridRecord, Change, Request>(
  grid: Pick<
    SavingGrid<Rec, Change, Request>,
    | "table"
    | "lists"
    | "rowActions"
    | "actions"
    | "fields"
    | "columns"
    | "ownDraftOf"
    | "ownSelectionOf"
    | "decidedInMenu"
    | "mayChange"
    | "hasMenu"
    | "decidesOwnDraft"
    | "ownItemsOf"
    | "rowKind"
    | "menuFor"
    | "setMenuFor"
    | "pointedAt"
    | "setPointedAt"
    | "records"
    | "rows"
    | "rowKey"
    | "activeNow"
    | "moveTo"
    | "clearable"
    | "clearNewRow"
    | "selected"
    | "closeSelected"
    | "withDrafts"
    | "allColumns"
    | "liveById"
    | "sharedById"
  > & {
    // How the user publishes their own draft, where they can.
    publishDraft: PublishDraft | undefined;
    afterDiscardAsked: AfterDiscardAsked;
  },
) {
  const {
    table,
    lists,
    rowActions,
    actions,
    fields,
    columns,
    ownDraftOf,
    ownSelectionOf,
    decidedInMenu,
    mayChange,
    hasMenu,
    decidesOwnDraft,
    ownItemsOf,
    rowKind,
    menuFor,
    setMenuFor,
    pointedAt,
    setPointedAt,
    records,
    rows,
    rowKey,
    activeNow,
    moveTo,
    clearable,
    clearNewRow,
    selected,
    closeSelected,
    withDrafts,
    allColumns,
    liveById,
    sharedById,
    publishDraft,
    afterDiscardAsked,
  } = grid;
  // Whether a row has a menu: a record with anything in it to offer, or a new row with something in
  // it to clear.
  const hasRowMenu = (row: Row<Rec>) =>
    row.newRow ? clearable(row.newRow) : hasMenu(row.record);

  // Which draft items a record's menu offers, and whether it offers removing the record.
  const offerOf = (record: Rec) =>
    recordMenuOffer({
      ownDraft: ownDraftOf(record),
      shownDraft: record.draft,
      changes: rowActions && mayChange(record),
      removable: table.removable?.(record) ?? true,
      editsOwnDraft: decidesOwnDraft(record),
      decides: decidedInMenu(record) !== undefined,
      publishes: publishDraft !== undefined,
    });

  // The user's own draft of a record, as publishing names it: as the page says, or else as the table
  // names the record's own draft.
  const publishedOf = (record: Rec, draft: DraftOf<Rec>): DraftSelection =>
    actions.publishes?.(record, draft) ?? ownSelectionOf(record);

  // What a record's menu offers to do with it, the same from its row and from its details panel:
  // following its links, the table's own items, deciding its draft, then the user's own draft and
  // removing the record. From its row, focus goes back to the table once an item changes it, as it
  // does from the panel once the record is gone, its draft having added it.
  const recordActionItems = (record: Rec, place: MenuPlace) => {
    const ownDraft = ownDraftOf(record);
    const deciding = decidedInMenu(record);
    const decides = table.menuDecides?.(record);
    // A draft keeps needing another approver once rejected, when it is no longer what Approve sends.
    const othersApprove =
      decides === undefined
        ? ownDraft?.state === "waiting" && ownDraft.needsOtherApprover === true
        : draftTotal(decides.approved) === 0;
    const offer = offerOf(record);
    const removeTurnedOff = offer.remove
      ? table.removeTurnedOff?.(record)
      : undefined;
    // Back to the row whose menu it was, in the active column, or, where that row is gone or the
    // menu was the panel's, to the active cell. Once the record leaves, to the row after its own, or
    // before it at the table's end, since cells are found by their rows.
    const backToTable = (recordLeaves = false) => {
      if (!menuPlace(place).backToTable && !recordLeaves) return;
      const active = activeNow();
      const ownRow = rows.findIndex((row) =>
        menuFor === undefined
          ? row.record?.id === record.id
          : rowKey(row) === menuFor.key,
      );
      const leavingRow = rows.findIndex((row) => row.record?.id === record.id);
      const besideLeaving =
        leavingRow + 1 < rows.length ? leavingRow + 1 : leavingRow - 1;
      const away = recordLeaves ? besideLeaving : active.row;
      moveTo(ownRow < 0 || recordLeaves ? away : ownRow, active.column);
      // A timeline has no cells to move to, so the name beside takes focus.
      if (recordLeaves) {
        focusRecordCell(
          besideOnTimeline(record.id) ?? rows.at(away)?.record?.id ?? "",
          String(columns.at(active.column)?.key),
        );
      }
    };
    const ownItems = ownItemsOf(
      record,
      place,
      menuPlace(place).backToTable
        ? () => {
            backToTable();
          }
        : () => {
            focusSoon(panelMenuId(record.id));
          },
    );
    return (
      <>
        {columns.map((column) => {
          if (column.menuItem !== undefined) {
            return (
              <Fragment key={column.key}>{column.menuItem(record)}</Fragment>
            );
          }
          const { MenuItem } = kindOf(column);
          return (
            MenuItem && (
              <MenuItem
                key={column.key}
                name={inMenuWords(column)}
                value={column.value(record)}
              />
            )
          );
        })}
        {ownItems}
        {/* A rejected draft is back with its makers, until they send it again. */}
        {deciding !== undefined && (
          <>
            {ownItems.length > 0 && <Menu.Divider />}
            <DecideItems
              approve={draftItemLabel("Approve", decides?.approvedOf)}
              reject={draftItemLabel("Reject", decides?.rejectedOf)}
              othersApprove={othersApprove}
              onDecide={(asking) => {
                actions.decide(
                  asking,
                  asking === "approve"
                    ? (decides?.approved ?? deciding)
                    : deciding,
                );
              }}
            />
          </>
        )}
        {offersOwn(offer) && (
          <>
            {(deciding !== undefined || ownItems.length > 0) && (
              <Menu.Divider />
            )}
            {ownDraft !== undefined &&
              publishDraft !== undefined &&
              offer.publish && (
                <SubmitItem
                  asked={publishedOf(record, ownDraft)}
                  onClick={() => {
                    publishDraft(
                      publishedOf(record, ownDraft),
                      menuPlace(place).backToTable ? backToTable : undefined,
                    );
                    backToTable();
                  }}
                />
              )}
            {ownDraft !== undefined && offer.resubmit && (
              <Menu.Item
                onClick={() => {
                  actions.resubmit(record, ownDraft);
                }}
              >
                Resubmit
              </Menu.Item>
            )}
            {ownDraft !== undefined && offer.discard && (
              <Menu.Item
                onClick={() => {
                  actions.discard(record, ownDraft);
                  afterDiscardAsked((discarded) => {
                    const leaves =
                      discarded &&
                      (discardRemoves(ownDraft) ||
                        table.discardTakesRow === true);
                    if (leaves || menuPlace(place).backToTable) {
                      backToTable(leaves);
                    } else focusSoon(panelMenuId(record.id));
                  });
                }}
              >
                {discardWords(ownDraft)}
              </Menu.Item>
            )}
            {offer.remove && (
              <>
                <ReasonedItem
                  color={removingColour}
                  reason={removeTurnedOff}
                  onClick={() => {
                    const go = () => {
                      actions.remove(record);
                      // Without drafts, the record leaves at once.
                      backToTable(!withDrafts);
                    };
                    if (actions.beforeRemoving === undefined) go();
                    else actions.beforeRemoving(record, go);
                  }}
                >
                  {table.removeLabel(record)}
                </ReasonedItem>
              </>
            )}
          </>
        )}
      </>
    );
  };

  // A record's row menu: whose it is, and its draft in words, then what it offers.
  const recordMenuItems = (record: Rec) => {
    const draft = record.draft as DraftOf<Rec> | undefined;
    return (
      <>
        {/* Names whose menu it is, and gives every menu somewhere to click that closes it. */}
        <MenuTitle>{table.nameOf(record)}</MenuTitle>
        {draft?.unpublished === true && <UnpublishedNote />}
        {draft && (
          <MenuDraftLines
            draft={draft}
            lines={[
              ...(table.draftSubject === undefined
                ? []
                : [[table.draftSubject(record)]]),
              ...draftLines(
                draft,
                ownChanges(
                  table.draftFields(record, draft, fields, lists),
                  allColumns,
                  record,
                  draft.unpublished === true
                    ? sharedById.get(record.id)
                    : undefined,
                  liveById.get(record.id),
                ),
              ),
            ]}
            // Set apart from the items after it, when any are offered.
            divider={
              mayChange(record) ||
              decidesOwnDraft(record) ||
              decidedInMenu(record) !== undefined ||
              ownItemsOf(record).length > 0
            }
          />
        )}
        {recordActionItems(record, "row")}
      </>
    );
  };

  // What a record's details panel offers in its menu, or none when it offers nothing.
  const panelMenuItems = (id: string) => {
    const record = records.find((one) => one.id === id);
    return record !== undefined &&
      !isPending(record) &&
      (ownItemsOf(record, "panel").length > 0 || offersAny(offerOf(record)))
      ? recordActionItems(record, "panel")
      : undefined;
  };

  const newRowMenuItems = (newRow: NewRow) => (
    <>
      <MenuTitle>{table.newRowLabel(rowKind({ newRow }))}</MenuTitle>
      <Menu.Item
        onClick={() => {
          clearNewRow(newRow);
        }}
      >
        Clear row
      </Menu.Item>
    </>
  );

  const rowMenuItems = (row: Row<Rec>) =>
    row.newRow ? newRowMenuItems(row.newRow) : recordMenuItems(row.record);

  // The menu of the row keyed, opened from its ⋯ at the place given.
  const rowMenu = (
    key: string,
    place: MoreButtonPlace,
    target: ReactNode,
    items: () => ReactNode,
  ) => (
    <Menu
      opened={
        menuFor !== undefined && menuFor.key === key && menuFor.place === place
      }
      onChange={(opened) => {
        setMenuFor(opened ? { key, place } : undefined);
      }}
      position="bottom-end"
      withinPortal
      hideDetached={false}
    >
      <Menu.Target>{target}</Menu.Target>
      <Menu.Dropdown
        onClick={closesOnBlankClick(() => {
          setMenuFor(undefined);
        })}
      >
        <OpenedItems items={items} />
      </Menu.Dropdown>
    </Menu>
  );

  // A row's ⋯, at its end or over its Name cell, both opening its menu.
  const rowMoreButton = (row: Row<Rec>) => (
    <MoreButton
      label={actionsFor(
        row.record
          ? table.nameOf(row.record)
          : table.newRowLabel(rowKind(row)).toLowerCase(),
      )}
      size="sm"
      // Tab moves between cells; the menu also opens with Shift+F10 on any of the row's cells.
      tabIndex={-1}
    />
  );

  // The controls over a row's Name cell: its details' button, which closes the details when they
  // are open, and its menu's ⋯, where it has them.
  const nameCellControls = (row: Row<Rec>) => {
    const { record } = row;
    const { showDetails } = table;
    const open = record?.id === selected;
    const details =
      record && showDetails !== undefined && !isPending(record)
        ? {
            name: table.nameOf(record),
            showsAs: table.showsAs,
            open,
            onShow: () => {
              if (open && closeSelected !== undefined) closeSelected(record.id);
              else showDetails(record);
            },
          }
        : undefined;
    const menu =
      hasRowMenu(row) &&
      rowMenu(rowKey(row), "name", rowMoreButton(row), () => rowMenuItems(row));
    return (
      (details !== undefined || menu !== false) && (
        <RowControls details={details} menu={menu} />
      )
    );
  };

  // The menu of the row last right-clicked, beside the pointer, drawn before any right-click.
  const pointerMenu = () => {
    const { key, place } = pointedAt ?? { key: "", place: noPoint };
    const row = rows.find((one) => rowKey(one) === key);
    return (
      <MenuAtPoint
        at={place}
        opened={menuFor?.key === key && menuFor.place === place}
        onClose={() => {
          setMenuFor(undefined);
        }}
      >
        {row !== undefined && rowMenuItems(row)}
      </MenuAtPoint>
    );
  };

  // A right-click on a row opens its menu beside the pointer, except in a field being typed in,
  // which keeps the browser's own, and in the row's menus, drawn elsewhere, whose clicks still reach
  // the row.
  const onRowContextMenu = (event: MouseEvent, row: Row<Rec>) => {
    const target = event.target as HTMLElement;
    if (
      !hasRowMenu(row) ||
      !event.currentTarget.contains(target) ||
      target.closest("input, textarea") !== null
    ) {
      return;
    }
    event.preventDefault();
    const opened = { key: rowKey(row), place: clickedPoint(event) };
    setPointedAt(opened);
    setMenuFor(opened);
  };
  // The key of the user's own private change to a record, whose marks' tips say why it waits.
  const heldKeyOf = (record: Rec): string | undefined =>
    ownDraftOf(record)?.unpublished === true
      ? draftKeysOf(ownSelectionOf(record))[0]
      : undefined;

  return {
    hasRowMenu,
    heldKeyOf,
    rowMenuItems,
    panelMenuItems,
    rowMenu,
    rowMoreButton,
    nameCellControls,
    pointerMenu,
    onRowContextMenu,
  };
}

export type MenuGrid<Rec extends GridRecord, Change, Request> = SavingGrid<
  Rec,
  Change,
  Request
> &
  ReturnType<typeof rowMenus<Rec, Change, Request>>;
