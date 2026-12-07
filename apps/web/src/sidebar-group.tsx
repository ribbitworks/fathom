// SPDX-License-Identifier: Apache-2.0

// A group of the sidebar's items under its heading, which folds it, and the tip naming an item in
// the collapsed rail.

import type { SidebarSection } from "@fathom/shared";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import {
  Stack,
  Text,
  Tooltip,
  UnstyledButton,
  VisuallyHidden,
} from "@mantine/core";
import {
  type RegisteredRouter,
  useRouter,
  useRouterState,
} from "@tanstack/react-router";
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
import { Grip, gripHolder } from "./move-items.tsx";
import { listClasses } from "./page-styles.ts";
import { droppedPlaces, liftedWhileDragging, stepOf } from "./moving.ts";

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

// How many new things an item holds, or its folded section's items do, read aloud after its name;
// nothing while none are new.
export function NewCount({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <span className={classes.newCount}>
      <span aria-hidden="true">{count}</span>
      <VisuallyHidden>, {count} new</VisuallyHidden>
    </span>
  );
}

// A sidebar link's look, marked as a selected row is while it is the current page.
export const sidebarLinkProps = (nested: boolean) => ({
  className: classes.link,
  activeOptions: currentWhen(nested),
  activeProps: {
    className: [classes.current, listClasses.selectedRow].join(" "),
  },
});

// When an item's link marks it as the current page, which a folded section keeps shown: any
// address below a nested page, and the page's own otherwise, whatever its search holds, such as a
// record's details or a grouping. Its links' activeOptions and the sidebar's matching share it.
export const currentWhen = (nested: boolean) => ({
  exact: !nested,
  fuzzy: nested,
  includeSearch: false,
});

// Whether a page is the current one, by the page the router has finished moving to. It is read
// again only as that page changes, not as its address's search does, such as a panel opening.
export function useCurrentPage(): (
  page: Parameters<RegisteredRouter["matchRoute"]>[0],
  nested: boolean,
) => boolean {
  const router = useRouter();
  useRouterState({ select: (state) => state.resolvedLocation?.pathname });
  return (page, nested) =>
    router.matchRoute(page, currentWhen(nested)) !== false;
}

// One of a section's items, by the key kept for it as the section's last page, and whether it is
// the current page.
export interface SidebarEntry {
  key: string;
  current: boolean;
  node: ReactNode;
  // How many new things the page holds, counted on its folded section's heading while hidden.
  fresh?: number;
}

// Moving a section's items, where people set their order, such as Mine's pages.
export interface SidebarMoving {
  // Moves the item with the first key to the place of the item with the second, as dropped there.
  move: (key: string, to: string) => void;
  // Moves the item one place up or down among all the section's items, shown or not.
  step: (key: string, by: -1 | 1) => void;
}

// The items shown, each draggable by its grip on a screen with a pointer, and moved a place by Alt
// with the up or down arrow while it has focus.
function MovableEntries({
  section,
  shown,
  moving,
}: {
  section: SidebarSection;
  shown: readonly SidebarEntry[];
  moving: SidebarMoving;
}) {
  return (
    <DragDropContext
      onDragEnd={(result) => {
        const places = droppedPlaces(result);
        const from = places && shown[places.from];
        const to = places && shown[places.to];
        if (from !== undefined && to !== undefined)
          moving.move(from.key, to.key);
      }}
    >
      <Droppable droppableId={section}>
        {(list) => (
          <div ref={list.innerRef} {...list.droppableProps}>
            {shown.map(({ key, node }, index) => (
              <Draggable key={key} draggableId={key} index={index}>
                {(item, snapshot) => (
                  <div
                    ref={item.innerRef}
                    {...item.draggableProps}
                    className={liftedWhileDragging(
                      [classes.movable, gripHolder].join(" "),
                      snapshot.isDragging,
                      classes.lifted,
                    )}
                    onKeyDown={(event) => {
                      const by = stepOf(event);
                      if (by === undefined) return;
                      event.preventDefault();
                      moving.step(key, by);
                    }}
                  >
                    {node}
                    <Grip
                      handle={item.dragHandleProps}
                      className={classes.grip}
                    />
                  </div>
                )}
              </Draggable>
            ))}
            {list.placeholder}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
}

// A section's items under its heading, which folds them for the account. Folded, only the current
// page shows, or else the last page opened in the section, unmarked; what comes after the items,
// such as New page, goes too, and the heading counts what is new in the pages it hides. The rail
// follows the folds, though its heading, a line, can't fold them.
export function SidebarGroup({
  section,
  label,
  rail,
  entries,
  after,
  moving,
}: {
  section: SidebarSection;
  label: string;
  rail: boolean;
  entries: readonly SidebarEntry[];
  after?: ReactNode;
  // The rail and a folded section move nothing; their items move from the section opened.
  moving?: SidebarMoving | undefined;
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
  const hiddenFresh = entries
    .filter((entry) => !shown.includes(entry))
    .reduce((sum, { fresh = 0 }) => sum + fresh, 0);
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
          <NewCount count={hiddenFresh} />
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
          <NewCount count={hiddenFresh} />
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
        {moving !== undefined && !rail && !isFolded ? (
          <MovableEntries section={section} shown={shown} moving={moving} />
        ) : (
          shown.map(({ key, node }) => <Fragment key={key}>{node}</Fragment>)
        )}
        {!isFolded && after}
      </Stack>
    </Stack>
  );
}
