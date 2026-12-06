// SPDX-License-Identifier: Apache-2.0

// A group of the sidebar's items under its heading, which folds it, and the tip naming an item in
// the collapsed rail.

import type { SidebarSection } from "@fathom/shared";
import { Stack, Text, Tooltip, UnstyledButton } from "@mantine/core";
import {
  Fragment,
  type ReactElement,
  type ReactNode,
  useEffect,
  useEffectEvent,
} from "react";
import { useFolds } from "./account-settings.ts";
import { foldedShown } from "./folds.ts";
import { Icon } from "./icons.tsx";
import classes from "./layout.module.css";

export const sidebarId = "sections";

// In the rail, each page's name shows beside its icon on hover or focus.
export function RailTip({
  rail,
  label,
  children,
}: {
  rail: boolean;
  label: string;
  children: ReactElement;
}) {
  return (
    <Tooltip
      label={label}
      position="right"
      disabled={!rail}
      events={{ hover: true, focus: true, touch: false }}
      withinPortal
    >
      {children}
    </Tooltip>
  );
}

// A sidebar link's look, marked as a selected row is while it is the current page.
export const sidebarLinkProps = (nested: boolean) => ({
  className: classes.link,
  activeOptions: currentWhen(nested),
  activeProps: { className: classes.current },
});

// When an item's link marks it as the current page, which a folded section keeps shown: any
// address below a nested page, and the page's own otherwise, whatever its search holds, such as a
// record's details or a grouping. Its links' activeOptions and the fold's useMatchRoute share it.
export const currentWhen = (nested: boolean) => ({
  exact: !nested,
  fuzzy: nested,
  includeSearch: false,
});

// One of a section's items, by the key kept for it as the section's last page, and whether it is
// the current page.
export interface SidebarEntry {
  key: string;
  current: boolean;
  node: ReactNode;
}

// A section's items under its heading, which folds them for the account. Folded, only the current
// page shows, or else the last page opened in the section, unmarked; what comes after the items,
// such as New page, goes too. The rail follows the folds, though its heading, a line, can't fold
// them.
export function SidebarGroup({
  section,
  label,
  rail,
  entries,
  after,
}: {
  section: SidebarSection;
  label: string;
  rail: boolean;
  entries: readonly SidebarEntry[];
  after?: ReactNode;
}) {
  const { read, folded, lastPage, flip, keepLast } = useFolds();
  const isFolded = folded(section);
  const currentKey = entries.find(({ current }) => current)?.key;
  const keep = useEffectEvent((page: string) => {
    keepLast(section, page);
  });
  // Once the folds are read, so a page opened before then is kept too.
  useEffect(() => {
    if (currentKey !== undefined) keep(currentKey);
  }, [read, currentKey]);
  const headingId = `${sidebarId}-${label}`;
  const itemsId = `${headingId}-items`;
  const shown = isFolded ? foldedShown(entries, lastPage(section)) : entries;
  return (
    <Stack
      gap={2}
      className={rail ? classes.railSection : undefined}
      role="group"
      aria-labelledby={headingId}
    >
      {rail ? (
        <Text
          id={headingId}
          className={[classes.section, classes.railHeading].join(" ")}
        >
          {label}
        </Text>
      ) : (
        <UnstyledButton
          id={headingId}
          className={[classes.section, classes.sectionButton].join(" ")}
          aria-expanded={!isFolded}
          aria-controls={itemsId}
          onClick={() => {
            flip(section);
          }}
        >
          <span>{label}</span>
          <span className={classes.chevron}>
            <Icon name="chevron" size={12} />
          </span>
        </UnstyledButton>
      )}
      <Stack
        gap={2}
        id={itemsId}
        className={
          rail ? [classes.items, classes.railSection].join(" ") : classes.items
        }
      >
        {shown.map(({ key, node }) => (
          <Fragment key={key}>{node}</Fragment>
        ))}
        {!isFolded && after}
      </Stack>
    </Stack>
  );
}
