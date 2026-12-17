// SPDX-License-Identifier: Apache-2.0

// A page's Draft menu: whether it shows drafts, live values or both, which drafts, and deciding
// them all.

import { Menu } from "@mantine/core";
import { type Show, showSchema } from "@fathom/shared";
import { type ReactNode } from "react";
import { drafts as draftCount } from "./decision-dialog.tsx";
import { useTurnedOff } from "./turned-off.tsx";
import { type Filter, isActive, type View } from "./table-view.ts";
import {
  AppMenu,
  DropButton,
  MenuChoices,
  MenuGroup,
  MenuNote,
  MenuToggle,
} from "./app-menu.tsx";
import { ChangedWords } from "./status-mark.tsx";
import { count } from "./numbers.ts";
import {
  type ChangeView,
  type AnyColumn,
  withPart,
  withFilter,
} from "./table-view-changes.ts";

const showLabels: Record<Show, string> = {
  both: "Drafts & Live",
  drafts: "Drafts applied",
  live: "Live only",
};

export const showLabel = (show: Show) =>
  // The choice is always one of the typed choices, each a key of the labels.
  // eslint-disable-next-line security/detect-object-injection
  showLabels[show];

// The Draft button of a table with drafts: a menu choosing which version of each record shows, the
// draft beside the live record, the draft applied, as everything will be once approved, or the
// live record alone, as everything is now, which is read only; and, where the table filters by
// draft, which rows show, which the live records alone have no drafts for. The button names the
// choice, and is marked while the filter is in use.
export function DraftMenu({
  show,
  onShow,
  filter,
  children,
}: {
  show: Show;
  onShow: (show: Show) => void;
  filter?: DraftFilter;
  // What may be done with drafts beyond choosing what to show, such as deciding all those shown.
  children?: ReactNode;
}) {
  const marked =
    filter !== undefined && isActive(filter.view.filters[filter.column.key]);
  const shown = showLabel(show);
  return (
    <AppMenu position="bottom-start" hideDetached={false}>
      <AppMenu.Target>
        <DropButton aria-label={`Draft: ${shown}${marked ? ", filtered" : ""}`}>
          <ChangedWords changed={marked}>{shown}</ChangedWords>
        </DropButton>
      </AppMenu.Target>
      <AppMenu.Dropdown>
        <MenuChoices
          label="Show"
          divided={false}
          choices={showSchema.options.map((each) => ({
            value: each,
            label: showLabel(each),
          }))}
          chosen={show}
          onChoose={onShow}
        />
        {filter && (
          <DraftFilterItems
            {...filter}
            disabled={show === "live"}
            // Rejected drafts are taken back with the drafts applied, so none shows as rejected.
            unavailable={show === "drafts" ? ["rejected"] : []}
          />
        )}
        {children}
      </AppMenu.Dropdown>
    </AppMenu>
  );
}

// Approving or rejecting every draft waiting among the records shown, in the Draft menu, for
// Approvers.
export function DecideAllItems({
  total,
  everywhere,
  disabled = false,
  onDecide,
}: {
  // The drafts waiting among those shown, which these decide, and all those the role could decide,
  // so the menu says when a search, filter, hidden column or Drafts applied hides some.
  total: number;
  everywhere: number;
  // While a change is still saving, so a draft not saved yet is never sent.
  disabled?: boolean;
  onDecide: (asking: "approve" | "reject") => void;
}) {
  return (
    <>
      <Menu.Divider />
      <Menu.Label>
        {total === everywhere
          ? "Waiting drafts"
          : `${count(total)} of ${count(everywhere)} waiting drafts shown`}
      </Menu.Label>
      <Menu.Item
        disabled={disabled}
        onClick={() => {
          onDecide("approve");
        }}
      >
        Approve {draftCount(total)}…
      </Menu.Item>
      <Menu.Item
        disabled={disabled}
        onClick={() => {
          onDecide("reject");
        }}
      >
        Reject {draftCount(total)}…
      </Menu.Item>
    </>
  );
}

// Why the filter is turned off: live records alone have no drafts to filter by.
const filterReason = "Shown with drafts";

interface DraftFilter {
  column: AnyColumn;
  view: View;
  onView: ChangeView;
  // Shown but unavailable while the live records alone show, since they have no drafts.
  disabled?: boolean;
  // The choices shown but unavailable, such as rejected drafts while they are taken back.
  unavailable?: readonly string[];
}

// The Draft menu's filter: which rows show, by whether they have a draft, waiting or rejected.
function DraftFilterItems({
  column,
  view,
  onView,
  disabled = false,
  unavailable = [],
}: DraftFilter) {
  const current = view.filters[column.key] ?? {};
  const any = current.any ?? [];
  const { line, control } = useTurnedOff(
    disabled ? filterReason : undefined,
    MenuNote,
  );
  const describedBy = control["aria-describedby"];
  const toggle = (next: Filter) => {
    onView(withFilter(view, column.key, next));
  };
  return (
    <>
      <Menu.Divider />
      <MenuGroup label="Filter">
        {line}
        {column.choices.map((choice) => (
          <MenuToggle
            key={choice.id}
            label={choice.label}
            on={any.includes(choice.id)}
            describedBy={describedBy}
            disabled={unavailable.includes(choice.id)}
            onToggle={(on) => {
              toggle(
                withPart(
                  current,
                  "any",
                  on
                    ? [...any, choice.id]
                    : any.filter((id) => id !== choice.id),
                ),
              );
            }}
          />
        ))}
        <MenuToggle
          label={column.emptyLabel}
          on={current.empty === true}
          describedBy={describedBy}
          onToggle={(on) => {
            toggle(withPart(current, "empty", on || undefined));
          }}
        />
      </MenuGroup>
    </>
  );
}
