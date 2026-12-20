// SPDX-License-Identifier: Apache-2.0

// The heading of a page: its title, its tabs and what switches how it shows its records, the Export
// icon and its main action.

import focusClasses from "./focus.module.css";
import { Group, SegmentedControl, Tabs, Title, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";
import { useCutTip } from "./cut-tip.ts";
import { useTabsOnOwnLine } from "./heading-fit.ts";
import { PageExportMenu } from "./page-export.tsx";
import headerClasses from "./page-header.module.css";
import { tablePageClasses } from "./page-styles.ts";

export const pageHeadingId = "page-heading";

export function PageHeader({
  title,
  mark,
  beside,
  tabs,
  action,
  tabActions,
  tabSwitch,
}: {
  title: string;
  // Before the title, such as a private page's ring.
  mark?: ReactNode;
  // The switch between the ways the page shows its records: after the title, or after the tabs.
  beside?: ReactNode;
  // The page's tabs, as `HeadingTabs`, whose tab list is what's measured. They and the switch take a
  // line of their own under the title and actions when the heading can't hold them all on one line.
  tabs?: ReactNode;
  action?: ReactNode;
  // The action each tab shows, drawn out of sight only to be measured, so the tabs take the same line
  // on every tab, as the one whose action needs the most room.
  tabActions?: readonly ReactNode[] | undefined;
  // The switch as the tabs that have one show it, holding its room after the tabs on a tab without it,
  // so nothing moves between tabs.
  tabSwitch?: ReactNode;
}) {
  // The heading stays one line however long the title, so the whole title goes in a tip.
  const { words, shown, target } = useCutTip();
  const follows = drawn(tabs) || drawn(beside);
  const {
    tabsOnOwnLine,
    headingRef,
    wordsRef,
    startRef,
    tabsRef,
    actionsRef,
    tabActionsRef,
  } = useTabsOnOwnLine({ follows, title, marked: mark !== undefined });
  return (
    <Group
      ref={headingRef}
      justify="space-between"
      align="center"
      gap="md"
      wrap="nowrap"
      mih="var(--fathom-heading-height)"
      className={[
        headerClasses.heading,
        tabsOnOwnLine ? headerClasses.tabsOnOwnLine : undefined,
      ].join(" ")}
    >
      <Group
        ref={startRef}
        gap="lg"
        align="center"
        wrap="nowrap"
        miw={0}
        className={headerClasses.start}
      >
        <Tooltip label={title} opened={shown}>
          <Title
            order={1}
            fz={22}
            // So a page landed on, such as after removing the one open, can put focus on its
            // heading, with no stop for Tab.
            id={pageHeadingId}
            tabIndex={-1}
            ref={words}
            className={[headerClasses.title, focusClasses.readFirst].join(" ")}
            {...target}
          >
            <span ref={wordsRef}>
              {mark}
              {title}
            </span>
          </Title>
        </Tooltip>
        {follows && (
          <div ref={tabsRef} className={headerClasses.tabs}>
            {tabs}
            {beside}
            {!drawn(beside) && drawn(tabSwitch) && (
              <div className={headerClasses.switchRoom} aria-hidden inert>
                {tabSwitch}
              </div>
            )}
          </div>
        )}
      </Group>
      <Group
        ref={actionsRef}
        gap="xs"
        justify="flex-end"
        className={headerClasses.actions}
      >
        <PageExportMenu />
        {action}
      </Group>
      {drawn(tabs) && (
        <div className={headerClasses.outOfSight} aria-hidden inert>
          <div ref={tabActionsRef} className={headerClasses.tabActions}>
            {tabActions?.map((one, index) => (
              <Group key={index} gap="xs" wrap="nowrap">
                <PageExportMenu />
                {one}
              </Group>
            ))}
          </div>
        </div>
      )}
    </Group>
  );
}

const drawn = (node: ReactNode) =>
  node !== undefined && node !== null && node !== false;

// The switch between the ways a page shows its records, such as Table and Board, for the heading's
// beside.
export function ModeSwitch<Mode extends string>({
  label = "What the page shows",
  name,
  modes,
  mode,
  onMode,
}: {
  label?: string;
  // Names each option's radio button after its own name, for a page that puts focus on one.
  name?: string;
  modes: readonly { value: Mode; label: string }[];
  mode: Mode;
  onMode: (mode: Mode) => void;
}) {
  return (
    <SegmentedControl<Mode>
      aria-label={label}
      {...(name === undefined ? {} : { name })}
      value={mode}
      onChange={onMode}
      data={[...modes]}
    />
  );
}

// A page's tabs, in its heading, such as Projects' tables. Arrow keys move between them.
export function HeadingTabs<Tab extends string>({
  id,
  label,
  tabs,
  tab,
  onTab,
}: {
  id: string;
  label: string;
  tabs: readonly { value: Tab; label: ReactNode }[];
  tab: Tab;
  onTab: (tab: Tab) => void;
}) {
  return (
    <Tabs
      id={id}
      value={tab}
      classNames={{
        list: tablePageClasses.headingTabs,
        tab: tablePageClasses.headingTab,
      }}
      onChange={(next) => {
        // A tab can't be cleared, so one always matches; the filter types it with no check. The open
        // tab selected again is left as it is, keeping its search, filters and grouping.
        for (const one of tabs.filter(
          ({ value }) => value === next && value !== tab,
        )) {
          onTab(one.value);
        }
      }}
    >
      <Tabs.List aria-label={label}>
        {tabs.map((one) => (
          <Tabs.Tab
            key={one.value}
            value={one.value}
            // Only the chosen tab's content is drawn, so only it has a panel to point at.
            aria-controls={
              one.value === tab ? tabPanelId(id, one.value) : undefined
            }
          >
            {one.label}
          </Tabs.Tab>
        ))}
      </Tabs.List>
    </Tabs>
  );
}

const tabPanelId = (id: string, tab: string) => `${id}-panel-${tab}`;

// The chosen tab's content, named by its tab, whose id Mantine makes from the tabs' id.
export function HeadingTabPanel({
  id,
  tab,
  children,
}: {
  id: string;
  tab: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={tabPanelId(id, tab)}
      aria-labelledby={`${id}-tab-${tab}`}
      className={tablePageClasses.tabPanel}
    >
      {children}
    </div>
  );
}
