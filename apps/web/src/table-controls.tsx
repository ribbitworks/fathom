// SPDX-License-Identifier: Apache-2.0

// The bar above a table, holding its search, filters, Group by, Draft and Views menus, and the
// sorting, filtering and marks of a column's own header.

import { Button, Group, Menu, Text } from "@mantine/core";
import { type ReactNode } from "react";
import { FilterPill, type ShownPageFilter } from "./filter-pills.tsx";
import { Icon } from "./icons.tsx";
import { metricsButtonId, metricsPanelId, metricsTitleId } from "./metrics.ts";
import { focusSoon } from "./focus.ts";
import {
  activeGrouping,
  activeThenBy,
  type BarFilter,
  filtersBesideColumns,
  groupedFirstBy,
  ungrouped,
  withGroupsReversed,
  notGrouped,
  notGroupedLabel,
  isActive,
  type Kind,
  emptyView,
  narrowsWith,
  setsApart,
  type View,
} from "./table-view.ts";
import { withPlaces, withUnit } from "./view-with.ts";
import type { GroupingChoice, GroupsHold } from "./row-groups.ts";
import { AppMenu, DropButton, MenuChoices } from "./app-menu.tsx";
import type { ColumnUnits } from "./record-table.ts";
import { pageClasses, tableHeadingClasses } from "./page-styles.ts";
import { FilterWords } from "./filter-words.tsx";
import { classWords } from "./class-marks.tsx";
import { count } from "./numbers.ts";
import { HiddenCount } from "./hidden-rows-shown.tsx";
import { DraftMenu } from "./draft-menu.tsx";
import { BarFilterButton } from "./table-filters.tsx";
import { TableSearch } from "./table-search.tsx";
import {
  type ChangeView,
  type AnyColumn,
  groupOrderNames,
  unsorted,
  withFilter,
} from "./table-view-changes.ts";
import {
  type SavedViews,
  type ViewChoice,
  type PageParts,
  ViewsMenu,
} from "./views-menu.tsx";

// The view sorted by a column too: as the next level, or, when it is sorted already, in its place
// with the direction given.
export function sortedBy(view: View, key: string, descending: boolean): View {
  const sorted = view.sort.some((level) => level.key === key);
  return {
    ...view,
    sort: sorted
      ? view.sort.map((level) =>
          level.key === key ? { key, descending } : level,
        )
      : [...view.sort, { key, descending }],
  };
}

// Each kind's sorts, ascending then descending.
const sortNames: Record<Kind, [string, string]> = {
  text: ["Sort A to Z", "Sort Z to A"],
  date: ["Oldest first", "Newest first"],
  month: ["Earliest first", "Latest first"],
  number: ["Lowest first", "Highest first"],
  duration: ["Lowest first", "Highest first"],
  choice: ["List order", "Reverse list order"],
  link: ["Sort A to Z", "Sort Z to A"],
  note: ["Sort A to Z", "Sort Z to A"],
  flag: ["Checked first", "Unchecked first"],
  // A link column's records are offered by name, so its list order is A to Z.
  record: ["Sort A to Z", "Sort Z to A"],
  files: ["Sort A to Z", "Sort Z to A"],
};

// How a column is sorted and filtered, in words for its header's name, such as ", sorted
// descending, level 2, filtered", or nothing when it is neither.
export function headerState(column: AnyColumn, view: View): string {
  const sort = view.sort.find((level) => level.key === column.key);
  const parts = [
    ...(sort
      ? [
          `sorted ${sort.descending ? "descending" : "ascending"}`,
          ...(view.sort.length > 1
            ? [`level ${String(view.sort.indexOf(sort) + 1)}`]
            : []),
        ]
      : []),
    ...(isActive(view.filters[column.key]) ? ["filtered"] : []),
  ];
  return [...classWords(column.dataClass), ...parts]
    .map((part) => `, ${part}`)
    .join("");
}

const noGrouping = { key: notGrouped, label: notGroupedLabel };

// Chooses what the rows are grouped by, or that they show as one list, and, for a table whose rows
// nest, what they're grouped by under each heading, from the other groupings, in one menu whose
// button names both. Choosing none, or the second grouping, as the first takes the second away.
function GroupingMenu({
  groupings,
  nests,
  view,
  onView,
}: {
  groupings: readonly GroupingChoice[];
  nests: boolean;
  view: View;
  onView: ChangeView;
}) {
  const inUse = activeGrouping(view, groupings);
  const offersThenBy = nests && inUse !== undefined;
  const thenBy = offersThenBy ? activeThenBy(view, groupings) : undefined;
  const choicesOf = (list: readonly { key: string; label: string }[]) =>
    list.map(({ key, label }) => ({ value: key, label }));
  return (
    <AppMenu position="bottom-start" hideDetached={false}>
      <AppMenu.Target>
        <DropButton>
          Group by
          {inUse !== undefined && `: ${inUse.label}`}
          {thenBy !== undefined && `, then ${thenBy.label}`}
        </DropButton>
      </AppMenu.Target>
      <AppMenu.Dropdown>
        <MenuChoices
          label={offersThenBy ? "Group by" : undefined}
          divided={false}
          choices={choicesOf([noGrouping, ...groupings])}
          chosen={(inUse ?? noGrouping).key}
          onChoose={(key) => {
            onView(
              groupedFirstBy(view, key === noGrouping.key ? undefined : key),
            );
          }}
        />
        {inUse !== undefined && (
          <GroupOrderChoices holds={inUse.holds} view={view} onView={onView} />
        )}
        {offersThenBy && (
          <MenuChoices
            label="Then by"
            choices={choicesOf([
              noGrouping,
              ...groupings.filter(({ key }) => key !== inUse.key),
            ])}
            chosen={(thenBy ?? noGrouping).key}
            onChoose={(key) => {
              onView({
                ...view,
                thenBy: key === noGrouping.key ? undefined : key,
              });
            }}
          />
        )}
        {inUse !== undefined && (
          <>
            <Menu.Divider />
            <Menu.Item
              onClick={() => {
                onView(ungrouped(view));
              }}
            >
              Clear grouping
            </Menu.Item>
          </>
        )}
      </AppMenu.Dropdown>
    </AppMenu>
  );
}

const reversedOrder = "reversed";

const rankedOrder = "ranked";

// The order the first grouping's groups run in, named by what they are, such as A to Z.
function GroupOrderChoices({
  holds,
  view,
  onView,
}: {
  holds: GroupsHold;
  view: View;
  onView: ChangeView;
}) {
  // Each kind of grouping always has its two names.
  // eslint-disable-next-line security/detect-object-injection
  const [ranked, reversed] = groupOrderNames[holds];
  return (
    <MenuChoices
      spokenLabel="Group order"
      choices={[
        { value: rankedOrder, label: ranked },
        { value: reversedOrder, label: reversed },
      ]}
      chosen={view.groupsReversed === true ? reversedOrder : rankedOrder}
      onChoose={(order) => {
        onView(withGroupsReversed(view, order === reversedOrder));
      }}
    />
  );
}

// The bar above a table: its search, the page's own filters, the Draft menu, the grouping and its
// Views menu; then a pill for each filter, since filters hide rows, how many rows there are, or how
// many are shown while some are hidden, and Clear all; and Metrics at its right end, which keeps its
// place on the first line where the rest wrap.
export function ViewBar({
  one,
  noun,
  columns: everyColumn,
  draftFilter,
  view,
  onView,
  shown,
  total,
  counted,
  countedNarrowed,
  hiddenRows,
  onLeave,
  saved,
  draftItems,
  choices,
  pageParts,
  timelineItems,
  groupings,
  nests = false,
  laysOutColumns = true,
  withDrafts = true,
  barFilters = [],
  pageFilter,
}: {
  // What the rows are, one and several, such as "person" and "people".
  one: string;
  noun: string;
  columns: readonly AnyColumn[];
  // The filter on drafts, which is not a column of the table, offered with the choice of what to
  // show in the Draft menu.
  draftFilter: AnyColumn;
  view: View;
  onView: ChangeView;
  shown: number;
  total: number;
  // For rows of several kinds, how many of each there are in all, such as "150 people and 6
  // planned hires".
  counted?: ReactNode;
  // The count while something narrows the rows, where the page words it its own way.
  countedNarrowed?: ReactNode;
  // How many rows the role can't see, said after the count unless the page words its count its own
  // way, as it then says them itself.
  hiddenRows?: number | undefined;
  // What the rows can be grouped by, for a table that groups them.
  groupings?: readonly GroupingChoice[] | undefined;
  // False for rows drawn their own way, such as a board's, or made for their grouping.
  nests?: boolean;
  // False for rows drawn their own way, such as a board's, which lay out no columns.
  laysOutColumns?: boolean;
  // Goes back to the table from the search field.
  onLeave: () => void;
  saved?: SavedViews | undefined;
  // Added to the Draft menu, after what to show and the filter.
  draftItems?: ReactNode;
  choices?: readonly ViewChoice[] | undefined;
  pageParts?: PageParts | undefined;
  // What the Views menu offers for the rows on the table's timeline, while it shows.
  timelineItems?: ReactNode;
  // False for a table whose records never have drafts.
  withDrafts?: boolean;
  // Filters across the whole table, each with its button after the search field.
  barFilters?: readonly BarFilter<never>[] | undefined;
  pageFilter?: ShownPageFilter | undefined;
}) {
  const filterOnly = filtersBesideColumns(draftFilter, barFilters);
  const columns = [...everyColumn, ...filterOnly];
  const narrowed = narrowsWith(view, pageFilter);
  const filters = columns.flatMap((column) => {
    const filter = view.filters[column.key];
    return filter && isActive(filter) ? [{ column, filter }] : [];
  });
  return (
    <Group gap="sm" mb="sm" wrap="nowrap" align="flex-start">
      <Group gap="sm" flex={1} miw={0}>
        <TableSearch
          label={`Search ${noun}`}
          value={view.search}
          onChange={(search, replace) => {
            onView({ ...view, search }, replace);
          }}
          onLeave={onLeave}
        />
        {barFilters.map((filter) => (
          <BarFilterButton
            key={filter.column.key}
            {...filter}
            view={view}
            onView={onView}
          />
        ))}
        {withDrafts && (
          <DraftMenu
            show={view.show}
            onShow={(show) => {
              onView({ ...view, show });
            }}
            filter={{ column: draftFilter, view, onView }}
          >
            {draftItems}
          </DraftMenu>
        )}
        {groupings !== undefined && (
          <GroupingMenu
            groupings={groupings}
            nests={nests}
            view={view}
            onView={onView}
          />
        )}
        {/* After the others, so it moves none of them when it appears. */}
        <ViewsMenu
          saved={saved}
          columns={everyColumn}
          filterOnly={filterOnly}
          view={view}
          onView={onView}
          onClear={() => {
            onView(emptyView, false, true);
          }}
          laysOutColumns={laysOutColumns}
          timelineItems={timelineItems}
          {...(choices === undefined ? {} : { choices })}
          {...(pageParts === undefined ? {} : { pageParts })}
          pageFilter={pageFilter}
          {...(groupings === undefined ? {} : { groupings })}
        />
        {pageFilter !== undefined && (
          <FilterPill
            removeLabel={`Remove filter: ${pageFilter.words}`}
            onRemove={() => {
              onView(pageFilter.off(view));
            }}
          >
            {pageFilter.words}
          </FilterPill>
        )}
        {filters.map(({ column, filter }) => (
          <FilterPill
            key={column.key}
            removeLabel={`Remove filter on ${column.label}`}
            onRemove={() => {
              onView(withFilter(view, column.key, undefined));
            }}
          >
            <FilterWords column={column} filter={filter} />
          </FilterPill>
        ))}
        {/* Together, so a long count never leaves Clear all on a line of its own. */}
        <Group gap="sm" wrap="nowrap" maw="100%">
          {/* Always there, so screen readers announce the count as it changes. */}
          <Text
            component="span"
            role="status"
            fz="sm"
            c="dimmed"
            className={pageClasses.figures}
          >
            {narrowed
              ? (countedNarrowed ?? (
                  <>
                    {count(shown)} of {count(total)}
                    <HiddenCount hidden={hiddenRows} />
                  </>
                ))
              : (counted ?? (
                  <>
                    {count(total)} {total === 1 ? one : noun}
                    <HiddenCount hidden={hiddenRows} />
                  </>
                ))}
          </Text>
          {(narrowed || setsApart(view)) && (
            <Button
              size="compact-sm"
              variant="default"
              className={pageClasses.clearAll}
              onClick={() => {
                // The metrics stay, counting every row and adding up what they did.
                onView({
                  ...emptyView,
                  breakdown: view.breakdown,
                  ...(view.sum === undefined ? {} : { sum: view.sum }),
                });
              }}
            >
              Clear all
            </Button>
          )}
        </Group>
      </Group>
      <Button
        id={metricsButtonId}
        variant={view.breakdown === undefined ? "default" : "light"}
        flex="none"
        aria-expanded={view.breakdown !== undefined}
        aria-controls={
          view.breakdown === undefined ? undefined : metricsPanelId
        }
        onClick={() => {
          if (view.breakdown === undefined) {
            onView({ ...view, breakdown: [] });
            focusSoon(metricsTitleId);
          } else onView({ ...view, breakdown: undefined });
        }}
      >
        Metrics
      </Button>
    </Group>
  );
}

// The marks beside a column's name: which way it is
// sorted, its level when sorted by several, and whether it is filtered. Screen readers hear these
// from the header's name, as headerState gives it.
export function HeaderMarks({
  column,
  view,
}: {
  column: AnyColumn;
  view: View;
}) {
  const sort = view.sort.find((level) => level.key === column.key);
  return (
    <span className={tableHeadingClasses.headerMarks} aria-hidden="true">
      {sort && (
        <>
          <Icon name={sort.descending ? "descending" : "ascending"} size={12} />
          {view.sort.length > 1 && <sup>{view.sort.indexOf(sort) + 1}</sup>}
        </>
      )}
      {isActive(view.filters[column.key]) && <Icon name="filter" size={12} />}
    </span>
  );
}

// The items of a column's menu that sort and filter it. Choosing a sort adds the column as the next
// level of the table's sort, or, when it is sorted already, changes its direction in place.
export function ColumnViewItems({
  column,
  view,
  onView,
  onFilter,
  breaksDown = false,
  units,
}: {
  column: AnyColumn;
  view: View;
  onView: ChangeView;
  // Opens the column's filter.
  onFilter: () => void;
  // Whether the metrics may break the rows down by the column.
  breaksDown?: boolean;
  // The units the column may be shown in, the first of which it starts in, and the decimal places
  // offered with those it starts with, if it offers several units.
  units?: ColumnUnits | undefined;
}) {
  const sorted = view.sort.some((level) => level.key === column.key);

  const filtered = isActive(view.filters[column.key]);
  const sortItem = (name: string, descending: boolean) => (
    <Menu.Item
      key={name}
      leftSection={<Icon name={descending ? "descending" : "ascending"} />}
      onClick={() => {
        onView(sortedBy(view, column.key, descending));
      }}
    >
      {name}
    </Menu.Item>
  );
  const [ascending, descending] = sortNames[column.kind];
  return (
    <>
      {sortItem(ascending, false)}
      {sortItem(descending, true)}
      {sorted && (
        <Menu.Item
          onClick={() => {
            onView(unsorted(view, column.key));
          }}
        >
          Clear sort
        </Menu.Item>
      )}
      <Menu.Divider />
      {column.filterable !== false && (
        <Menu.Item leftSection={<Icon name="filter" />} onClick={onFilter}>
          Filter…
        </Menu.Item>
      )}
      {filtered && (
        <Menu.Item
          onClick={() => {
            onView(withFilter(view, column.key, undefined));
          }}
        >
          Clear filter
        </Menu.Item>
      )}
      {breaksDown && (
        <Menu.Item
          leftSection={<Icon name="metrics" />}
          onClick={() => {
            onView({ ...view, breakdown: [column.key] });
            focusSoon(metricsTitleId);
          }}
        >
          Metrics
        </Menu.Item>
      )}
      {units !== undefined && (
        <>
          <MenuChoices
            label="Show in"
            choices={units.offered.map(({ key, label }) => ({
              value: key,
              label,
            }))}
            chosen={column.unit?.key}
            onChoose={(key) => {
              // A filter's numbers are in the unit it was set in, so it goes with the unit.
              onView(
                withFilter(
                  withUnit(
                    view,
                    column.key,
                    key === units.offered[0].key ? undefined : key,
                  ),
                  column.key,
                  undefined,
                ),
              );
            }}
          />
          <MenuChoices
            label="Decimal places"
            choices={units.places.offered.map((places) => ({
              value: String(places),
              label: String(places),
            }))}
            chosen={String(column.places)}
            onChoose={(chosen) => {
              const places = Number(chosen);
              onView(
                withPlaces(
                  view,
                  column.key,
                  places === units.places.starting ? undefined : places,
                ),
              );
            }}
          />
        </>
      )}
    </>
  );
}
