// SPDX-License-Identifier: Apache-2.0

// A page's Views menu: its saved views, the parts of the view each holds, and the table's own
// choices of which records it shows.

import { Menu, Text, VisuallyHidden } from "@mantine/core";
import {
  allOf,
  byName,
  type SavedView,
  type UnusableView,
  type ViewScope,
} from "@fathom/shared";
import { Fragment, type ReactNode, useId, useRef, useState } from "react";
import { type ShownPageFilter } from "./filter-pills.tsx";
import { focusOnceGone } from "./focus.ts";
import { tableCellOrHeading } from "./grid-row.tsx";
import { Icon } from "./icons.tsx";
import {
  activeGrouping,
  activeThenBy,
  isActive,
  emptyView,
  knownView,
  hiddenColumnsOf,
  shownColumnsOf,
  withHidden,
  sameView,
  type View,
  viewFrom,
} from "./table-view.ts";
import type { GroupingChoice } from "./row-groups.ts";
import {
  AppMenu,
  DropButton,
  MenuChoices,
  MenuToggle,
  ReasonedItem,
  Tick,
} from "./app-menu.tsx";
import { ChangedWords } from "./status-mark.tsx";
import { describeFilter } from "./filter-words.tsx";
import { count } from "./numbers.ts";
import { showLabel } from "./draft-menu.tsx";
import {
  type ChangeView,
  type AnyColumn,
  groupOrderNames,
  unsorted,
} from "./table-view-changes.ts";
import { removingColour } from "./theme.ts";

// The columns the view shows in a unit or to decimal places of their own, such as Effort in
// person-weeks to 1 decimal place.
function unitsShown(view: View, columns: readonly AnyColumn[]): string[] {
  const units = new Map(Object.entries(view.units ?? {}));
  const places = new Map(Object.entries(view.places ?? {}));
  return columns.flatMap(({ key, label, unit, places: shownTo }) => {
    const words = [
      ...(units.has(key) && unit !== undefined ? [`in ${unit.name}`] : []),
      ...(places.has(key) && shownTo !== undefined
        ? [
            `to ${String(shownTo)} decimal ${shownTo === 1 ? "place" : "places"}`,
          ]
        : []),
    ];
    return words.length === 0 ? [] : [`${label} ${words.join(" ")}`];
  });
}

// The names of the columns whose widths the view sets, in the table's order.
function widened(view: View, columns: readonly AnyColumn[]): string[] {
  return columns
    .filter((column) => view.widths?.[column.key] !== undefined)
    .map(({ label }) => label);
}

// The frozen columns in words: the last one frozen, after `upTo`, or `none`.
function frozenUpTo(
  frozen: number,
  columns: readonly AnyColumn[],
  upTo: string,
  none: string,
): string {
  const last = columns.slice(0, frozen).at(-1);
  return last === undefined ? none : `${upTo} ${last.label}`;
}

// A part of a view in words, as the Save view dialog lists it, such as Metrics: Position by Site.
export interface ViewPart {
  name: string;
  value: string;
}

// What saving a view keeps, part by part, so it is clear that what the Draft menu shows and the
// metrics are kept too. Parts on columns the table does not have are left out, as the view leaves
// them out.
export function viewParts(
  view: View,
  columns: readonly AnyColumn[],
  filterOnly: readonly AnyColumn[] = [],
  {
    groupings = [],
    choices = [],
    pageParts = noPageParts,
    pageFilter,
  }: {
    groupings?: readonly GroupingChoice[];
    choices?: readonly ViewChoice[];
    pageParts?: PageParts;
    pageFilter?: ShownPageFilter | undefined;
  } = {},
): ViewPart[] {
  const labelOf = (key: string) =>
    columns.filter((column) => column.key === key).map(({ label }) => label);
  const filters = [...columns, ...filterOnly].flatMap((column) => {
    const filter = view.filters[column.key];
    return filter && isActive(filter) ? [describeFilter(column, filter)] : [];
  });
  const sort = view.sort.flatMap(({ key, descending }) =>
    labelOf(key).map((label) => `${label} ${descending ? "↓" : "↑"}`),
  );
  const breakdown = (view.breakdown ?? []).flatMap(labelOf);
  const widths = widened(view, columns);
  const shownIn = unitsShown(view, columns);
  // A column hidden at first is named only once the view shows it.
  const hidden = hiddenColumnsOf(view, columns)
    .filter(({ hiddenAtFirst }) => hiddenAtFirst !== true)
    .map(({ label }) => label);
  const shownAtFirstHidden = shownColumnsOf(view, columns)
    .filter(({ hiddenAtFirst }) => hiddenAtFirst === true)
    .map(({ label }) => label);
  const first = activeGrouping(view, groupings);
  const thenBy = activeThenBy(view, groupings);
  const grouping =
    first === undefined
      ? undefined
      : thenBy === undefined
        ? first.label
        : `${first.label}, then ${thenBy.label}`;
  return [
    ...choiceParts(view, choices),
    ...pageParts(view),
    ...(view.search.trim() === ""
      ? []
      : [{ name: "Search", value: `“${view.search.trim()}”` }]),
    ...[
      ...(pageFilter === undefined ? [] : [pageFilter.words]),
      ...filters,
    ].map((value) => ({ name: "Filter", value })),
    ...(sort.length === 0 ? [] : [{ name: "Sort", value: sort.join(", ") }]),
    ...(view.show === "both"
      ? []
      : [{ name: "Draft", value: showLabel(view.show) }]),
    ...(breakdown.length === 0
      ? []
      : [{ name: "Metrics", value: breakdown.join(" by ") }]),
    ...(view.sum === undefined
      ? []
      : [{ name: "Measure", value: labelOf(view.sum).at(0) ?? "Nothing" }]),
    ...(grouping === undefined ? [] : [{ name: "Group by", value: grouping }]),
    ...(first === undefined || view.groupsReversed !== true
      ? []
      : [{ name: "Group order", value: groupOrderNames[first.holds][1] }]),
    ...(view.frozen === undefined
      ? []
      : [
          {
            name: "Frozen",
            value: frozenUpTo(
              view.frozen,
              shownColumnsOf(view, columns),
              "Up to",
              "None",
            ),
          },
        ]),
    ...(view.order === undefined
      ? []
      : [{ name: "Column order", value: "Moved" }]),
    ...(hidden.length === 0
      ? []
      : [{ name: "Hidden", value: hidden.join(", ") }]),
    ...(shownAtFirstHidden.length === 0
      ? []
      : [{ name: "Shown", value: shownAtFirstHidden.join(", ") }]),
    ...(widths.length === 0
      ? []
      : [{ name: "Widths", value: widths.join(", ") }]),
    ...(shownIn.length === 0
      ? []
      : [{ name: "Units", value: shownIn.join(", ") }]),
  ];
}

// A table's saved views, the one its view started from, if any, and what can be done with them.
export interface SavedViews {
  views: readonly SavedView[];
  // The user's own personal views their role can no longer use, which they may rename or delete.
  unusable: readonly UnusableView[];
  applied: string | undefined;
  // The day or month a view opens on, as its line names it, for one that keeps one.
  keptOn: (saved: SavedView) => string | undefined;
  // Whether a view saved may keep the day or month the page shows, so even one with nothing else
  // set is worth saving.
  keepsTime: boolean;
  // Whether the day or month shown differs from the one applied keeps, or, with none applied, from
  // today's, as any other part of the view may.
  timeChanged: (current: SavedView | undefined) => boolean;
  onApply: (view: View, id: string) => void;
  // Opens the dialog naming a new saved view for the table's view, listing what saving it keeps.
  onSave: (view: View, parts: readonly ViewPart[]) => void;
  onRename: (saved: SavedView | UnusableView) => void;
  onUpdate: (saved: SavedView, view: View) => void;
  onDelete: (saved: SavedView) => void;
  // Asks first, since deleting a view that can't be used can't be undone.
  onDeleteUnusable: (saved: UnusableView) => void;
  onScope: (saved: SavedView, scope: ViewScope) => void;
}

// A choice of which records a table shows, beyond its filters, last in its Views menu and kept in
// its view, such as Show retired: an item ticked while on, naming how many records it adds.
export interface ViewChoice {
  label: string;
  count: number;
  on: (view: View) => boolean;
  turned: (view: View, on: boolean) => View;
  // How the Save view dialog names it while on.
  part: ViewPart;
  // Whether, as the view has it, it leaves out any of the table's records.
  leavesOut: boolean;
}

// The parts of a view its page's own choices set outside the Views menu, such as Features' Board, as
// the Save view dialog names them.
export type PageParts = (view: View) => ViewPart[];

const noPageParts: PageParts = () => [];

// The parts of a view its page's choices set, as the Save view dialog names them.
const choiceParts = (view: View, choices: readonly ViewChoice[]): ViewPart[] =>
  choices.filter((choice) => choice.on(view)).map(({ part }) => part);

// What a view its maker can no longer use is missing, as its line in the Views menu says it.
export function missingWords({ missing }: UnusableView): string[] {
  return [
    ...(missing.columns.length === 0
      ? []
      : [`Uses ${allOf(missing.columns)}, which this role can't see.`]),
    ...(missing.groupings.length === 0
      ? []
      : [`Grouped by ${allOf(missing.groupings)}, which this role can't see.`]),
  ];
}

// A view its maker can no longer use, dimmed under My views with what it's missing, its own menu
// offering Rename… and Delete… alone.
function UnusableItem({
  unusable,
  onRename,
  onDelete,
}: {
  unusable: UnusableView;
  onRename: () => void;
  onDelete: () => void;
}) {
  const lines = missingWords(unusable);
  return (
    <Menu.Sub>
      <Menu.Sub.Target>
        <Menu.Sub.Item
          leftSection={<Tick chosen={false} />}
          rightSection={<Icon name="chevron" />}
        >
          <Text component="span" display="block" c="dimmed" fz="sm">
            {unusable.name}
          </Text>
          {lines.map((line) => (
            <Text
              key={line}
              component="span"
              display="block"
              c="dimmed"
              fz="xs"
            >
              {line}
            </Text>
          ))}
        </Menu.Sub.Item>
      </Menu.Sub.Target>
      <Menu.Sub.Dropdown>
        <Menu.Item onClick={onRename}>Rename…</Menu.Item>
        <Menu.Item color={removingColour} onClick={onDelete}>
          Delete…
        </Menu.Item>
      </Menu.Sub.Dropdown>
    </Menu.Sub>
  );
}

// Some of a page's choices, near the end of its Views menu.
function ChoiceItems({
  choices,
  view,
  onView,
}: {
  choices: readonly ViewChoice[];
  view: View;
  onView: ChangeView;
}) {
  return choices.map((choice) => (
    <MenuToggle
      key={choice.label}
      label={`${choice.label} (${count(choice.count)})`}
      on={choice.on(view)}
      onToggle={(on) => {
        onView(choice.turned(view, on));
      }}
    />
  ));
}

export const viewScopes: Record<
  ViewScope,
  {
    heading: string;
    changesTo: ViewScope;
    changeLabel: string;
    changedVerb: string;
  }
> = {
  personal: {
    heading: "My views",
    changesTo: "shared",
    changeLabel: "Share",
    changedVerb: "Shared",
  },
  shared: {
    heading: "Shared views",
    changesTo: "personal",
    changeLabel: "Stop sharing",
    changedVerb: "Stopped sharing",
  },
};

interface ViewsMenuProps {
  saved?: SavedViews | undefined;
  columns: readonly AnyColumn[];
  filterOnly?: readonly AnyColumn[];
  view: View;
  onView: ChangeView;
  // Clears the view, leaving the saved view it started from.
  onClear: () => void;
  choices?: readonly ViewChoice[];
  pageParts?: PageParts;
  // A filter of the page's own in use, which Save view names with the column filters.
  pageFilter?: ShownPageFilter | undefined;
  groupings?: readonly GroupingChoice[];
  // False above rows drawn their own way, such as a board's, which lay out no columns, so the sort,
  // units and frozen, moved, hidden and widened columns the view keeps for its table aren't offered
  // there.
  laysOutColumns?: boolean;
  // What it offers for the rows on the table's timeline, while it shows, such as adding them all.
  timelineItems?: ReactNode;
}

const unchangedReason = "The view has no changes.";

// What the view has that the menu offers something for: whether it sets anything, whether saving it
// keeps anything, and the timeline's own items.
function offeredFor(
  view: View,
  { saved, timelineItems }: Pick<ViewsMenuProps, "saved" | "timelineItems">,
) {
  const empty = sameView(view, emptyView);
  return {
    empty,
    // A view worth saving: one that sets something, or any on a page whose views may keep its day.
    savable: !empty || saved?.keepsTime === true,
    listed: (saved?.views.length ?? 0) + (saved?.unusable.length ?? 0) > 0,
    addsToTimeline: timelineItems !== undefined && timelineItems !== false,
  };
}

// The view a table's view started from, if any, and whether the table's has changed since.
function startedFrom(
  view: View,
  {
    saved,
    columns,
    filterOnly = [],
  }: Pick<ViewsMenuProps, "saved" | "columns" | "filterOnly">,
) {
  // Each saved view as the table can show it, without columns deleted since.
  const shownAs = (each: SavedView) =>
    knownView(viewFrom(each.definition), columns, filterOnly);
  const current = saved?.views.find((each) => each.id === saved.applied);
  const timeChanged = saved?.timeChanged(current) === true;
  return {
    shownAs,
    current,
    timeChanged,
    changed:
      !sameView(current ? shownAs(current) : emptyView, view) || timeChanged,
  };
}

// The menu of a table's saved views, named after the one the view started from, marked when the
// view has changed since, or, with none applied, from the table's default view.
export function ViewsMenu(props: ViewsMenuProps) {
  const { columns, view, choices = [], laysOutColumns = true } = props;
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  // Opened again before it has faded away, the menu lists afresh all the same.
  const [openings, setOpenings] = useState(0);
  const { savable, listed, addsToTimeline } = offeredFor(view, props);
  // A column hidden at first is shown again from here, even before the view sets anything.
  const offersNothing =
    !listed &&
    !savable &&
    choices.length === 0 &&
    !addsToTimeline &&
    (!laysOutColumns || hiddenColumnsOf(view, columns).length === 0);
  // While the menu is open it stays, though what it offered has since been ticked.
  if (!open && offersNothing) return null;
  const { current, changed } = startedFrom(view, props);
  return (
    // Its unusable views' menus open beside it, inside its dropdown, so the dropdown doesn't scroll
    // or clip them, nor is it held to the window's room, as other menus are; it sits at the page's
    // top and is short.
    <AppMenu
      position="bottom-start"
      hideDetached={false}
      middlewares={{ flip: true, shift: true }}
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setOpenings((count) => count + 1);
        } else if (offersNothing) {
          // Its button goes as it closes.
          focusOnceGone(() => button.current ?? undefined, tableCellOrHeading);
        }
      }}
    >
      <AppMenu.Target>
        <DropButton
          ref={button}
          aria-label={`Views${current ? `: ${current.name}` : ""}${changed ? ", changed" : ""}`}
        >
          <ChangedWords changed={changed}>
            {current?.name ?? "Views"}
          </ChangedWords>
        </DropButton>
      </AppMenu.Target>
      <AppMenu.Dropdown style={{ overflow: "visible" }}>
        <ViewsMenuItems key={openings} {...props} />
      </AppMenu.Dropdown>
    </AppMenu>
  );
}

// What the menu holds, drawn each time it opens. What it lists is what the view had as it opened, so
// a tick, which leaves it open, moves nothing under the pointer.
function ViewsMenuItems(props: ViewsMenuProps) {
  const {
    saved,
    columns,
    filterOnly = [],
    view,
    onView,
    onClear,
    choices = [],
    pageParts = noPageParts,
    pageFilter,
    groupings = [],
    laysOutColumns = true,
    timelineItems,
  } = props;
  const [opened] = useState(view);
  const { listed, addsToTimeline } = offeredFor(opened, props);
  // The actions under Manage views follow the view as it is now, turning on where they are, so a
  // tick that changes the view moves nothing under the pointer.
  const { empty, savable } = offeredFor(view, props);
  const { shownAs, current, timeChanged, changed } = startedFrom(view, props);
  const unchangedId = useId();
  const views = saved?.views ?? [];
  const unusable = saved?.unusable ?? [];
  // Each level of the sort, in order, with its column; a column the table does not have is left
  // out.
  const sorts = opened.sort.flatMap(({ key, descending }) =>
    columns
      .filter((column) => column.key === key)
      .map((column) => ({ column, descending })),
  );
  const widths = widened(opened, columns);
  const shownIn = unitsShown(opened, columns);
  const hidden = hiddenColumnsOf(opened, columns);
  const hiddenNow = new Set(
    hiddenColumnsOf(view, columns).map(({ key }) => key),
  );
  // What the view sets beyond the rows it shows, each part set apart, removing what it names. Each
  // only changes the table, so none is offered above rows drawn their own way.
  const sections = [
    {
      key: "sort",
      items: sorts.length > 0 && (
        <>
          <Menu.Label>Sort</Menu.Label>
          {sorts.map(({ column, descending }) => (
            <Menu.Item
              key={column.key}
              rightSection={<Icon name="close" size={12} />}
              onClick={() => {
                onView(unsorted(view, column.key));
              }}
            >
              {column.label}{" "}
              <Icon name={descending ? "descending" : "ascending"} size={12} />
              <VisuallyHidden>
                {descending ? "descending" : "ascending"}, remove sort
              </VisuallyHidden>
            </Menu.Item>
          ))}
        </>
      ),
    },
    {
      key: "frozen",
      items: opened.frozen !== undefined && (
        <Menu.Item
          rightSection={<Icon name="close" size={12} />}
          onClick={() => {
            onView({ ...view, frozen: undefined });
          }}
        >
          {frozenUpTo(
            opened.frozen,
            shownColumnsOf(opened, columns),
            "Frozen to",
            "Unfrozen",
          )}
          <VisuallyHidden>, reset</VisuallyHidden>
        </Menu.Item>
      ),
    },
    {
      key: "order",
      items: opened.order !== undefined && (
        <Menu.Item
          rightSection={<Icon name="close" size={12} />}
          onClick={() => {
            onView({ ...view, order: undefined });
          }}
        >
          Columns moved
          <VisuallyHidden>, reset</VisuallyHidden>
        </Menu.Item>
      ),
    },
    {
      key: "widths",
      items: widths.length > 0 && (
        <Menu.Item
          rightSection={<Icon name="close" size={12} />}
          onClick={() => {
            onView({ ...view, widths: undefined });
          }}
        >
          Widths: {widths.join(", ")}
          <VisuallyHidden>, reset</VisuallyHidden>
        </Menu.Item>
      ),
    },
    {
      key: "units",
      items: shownIn.length > 0 && (
        <Menu.Item
          rightSection={<Icon name="close" size={12} />}
          onClick={() => {
            onView({ ...view, units: undefined, places: undefined });
          }}
        >
          Units: {shownIn.join(", ")}
          <VisuallyHidden>, reset</VisuallyHidden>
        </Menu.Item>
      ),
    },
  ].filter(({ items }) => laysOutColumns && items !== false);
  // Which rows are on the timeline is part of the view, so what adds them is offered with its parts.
  if (addsToTimeline) {
    sections.unshift({ key: "timeline", items: <>{timelineItems}</> });
  }
  const clears = !empty || current !== undefined || timeChanged;
  const saves = saved !== undefined && savable;
  const owns = saved !== undefined && current?.canChange === true;
  // Why an action is greyed, in a hidden line and its tip rather than a line under it, which would
  // go as it turns on, moving what is below.
  const unchanged = {
    describedBy: unchangedId,
    title: unchangedReason,
  };
  const greyed =
    !clears || (saved !== undefined && !saves) || (owns && !changed);
  const hiddenShown = laysOutColumns ? hidden : [];
  // A choice showing records otherwise left out goes under Hidden; one keeping only some, such as
  // Over, hides nothing, so it stands apart before it.
  const shows = choices.filter(({ part }) => part.name === "Show");
  const keeps = choices.filter(({ part }) => part.name !== "Show");
  const hides = hiddenShown.length > 0 || shows.length > 0;
  return (
    <>
      {saved &&
        Object.entries(viewScopes).map(([scope, { heading }]) => {
          const grouped = views.filter((each) => each.scope === scope);
          const dimmed = scope === "personal" ? unusable : [];
          return (
            grouped.length + dimmed.length > 0 && (
              <MenuChoices
                key={scope}
                label={heading}
                divided={false}
                after={[...dimmed].sort(byName).map((each) => (
                  <UnusableItem
                    key={each.id}
                    unusable={each}
                    onRename={() => {
                      saved.onRename(each);
                    }}
                    onDelete={() => {
                      saved.onDeleteUnusable(each);
                    }}
                  />
                ))}
                choices={grouped.sort(byName).map((each) => ({
                  value: each.id,
                  label: each.name,
                  note: saved.keptOn(each),
                }))}
                chosen={saved.applied}
                onChoose={(id) => {
                  // The view chosen, always one of the group's: an early return for none
                  // could never run, and an assertion would hide a mistake.
                  grouped
                    .filter((each) => each.id === id)
                    .forEach((each) => {
                      saved.onApply(shownAs(each), id);
                    });
                }}
              />
            )
          );
        })}
      {sections.length > 0 && listed && <Menu.Divider />}
      {sections.map((section, at) => (
        <Fragment key={section.key}>
          {at > 0 && <Menu.Divider />}
          {section.items}
        </Fragment>
      ))}
      {(listed || sections.length > 0) && <Menu.Divider />}
      <Menu.Label>Manage views</Menu.Label>
      {greyed && (
        <VisuallyHidden id={unchangedId}>{unchangedReason}</VisuallyHidden>
      )}
      <ReasonedItem {...(clears ? { onClick: onClear } : unchanged)}>
        Clear view
      </ReasonedItem>
      {saved !== undefined && (
        <ReasonedItem
          {...(saves ? {} : unchanged)}
          onClick={() => {
            saved.onSave(
              view,
              viewParts(view, columns, filterOnly, {
                groupings,
                choices,
                pageParts,
                pageFilter,
              }),
            );
          }}
        >
          {current === undefined ? "Save view…" : "Save as new view…"}
        </ReasonedItem>
      )}
      {owns && (
        <>
          <ReasonedItem
            {...(changed ? {} : unchanged)}
            onClick={() => {
              saved.onUpdate(current, view);
            }}
          >
            Update view
          </ReasonedItem>
          <Menu.Item
            onClick={() => {
              saved.onRename(current);
            }}
          >
            Rename…
          </Menu.Item>
          {current.canShare && (
            <Menu.Item
              onClick={() => {
                saved.onScope(current, viewScopes[current.scope].changesTo);
              }}
            >
              {viewScopes[current.scope].changeLabel}
            </Menu.Item>
          )}
          <Menu.Item
            color={removingColour}
            onClick={() => {
              saved.onDelete(current);
            }}
          >
            Delete view
          </Menu.Item>
        </>
      )}
      {keeps.length > 0 && <Menu.Divider />}
      <ChoiceItems choices={keeps} view={view} onView={onView} />
      {hides && <Menu.Divider />}
      {hides && <Menu.Label>Hidden</Menu.Label>}
      {hiddenShown.length > 1 && (
        <Menu.Item
          onClick={() => {
            onView(
              withHidden(
                view,
                columns,
                hiddenShown.map(({ key }) => key),
                false,
              ),
            );
          }}
        >
          Show all columns
        </Menu.Item>
      )}
      {hiddenShown.map((column) => (
        <MenuToggle
          key={column.key}
          label={`Show ${column.label}`}
          on={!hiddenNow.has(column.key)}
          onToggle={(on) => {
            onView(withHidden(view, columns, [column.key], !on));
          }}
        />
      ))}
      <ChoiceItems choices={shows} view={view} onView={onView} />
    </>
  );
}
