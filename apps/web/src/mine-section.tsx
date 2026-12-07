// SPDX-License-Identifier: Apache-2.0

// Mine, in the sidebar after People: the signed-in person's own pages, each after the private
// ring, in their order, the first few then Show all, then New page.

import {
  type ListedPrivatePage,
  pageNeeds,
  type Permission,
  privatePageCaps,
  reaches,
  roomLeft,
  tooManyPages,
} from "@fathom/shared";
import { Text, UnstyledButton, VisuallyHidden } from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import { Link, useMatchRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useFolds } from "./account-settings.ts";
import { firstFewShown, showAllWords } from "./folds.ts";
import foldedNoteClasses from "./folded-note.module.css";
import { Icon } from "./icons.tsx";
import classes from "./layout.module.css";
import { menuChoice } from "./last-views.ts";
import { NewPageDialog } from "./new-page-dialog.tsx";
import { useMineChanges } from "./mine-changes.tsx";
import { minePageLinkId, privatePagesQuery } from "./private-pages.ts";
import {
  currentWhen,
  RailTip,
  SidebarGroup,
  sidebarLinkProps,
} from "./sidebar-group.tsx";
import { PrivateRing } from "./status-mark.tsx";
import {
  HiddenReasonLine,
  type ReasonLineProps,
  useTurnedOff,
} from "./turned-off.tsx";

export const mineLabel = "Mine";

// The line under New page saying why it's turned off, starting where its words do.
const SidebarReasonLine = ({ id, children }: ReasonLineProps) => (
  <Text id={id} size="xs" className={classes.sidebarReason}>
    {children}
  </Text>
);

const minePrefix = "/mine/";

// Whether a role's permissions show Mine.
export const showsMine = (permissions: readonly Permission[]): boolean =>
  reaches(pageNeeds.mine, permissions);

// Whether a role's permissions open the page at an address, as far as Mine decides: every page
// outside Mine, and Mine's pages where they show Mine.
export const opensUnderMine = (
  pathname: string,
  permissions: readonly Permission[],
): boolean => !pathname.startsWith(minePrefix) || showsMine(permissions);

// A page's first character, which stands for it in the rail, as other items' icons do.
const firstCharacter = (name: string): string =>
  Array.from(name).slice(0, 1).join("");

function PageItem({ page, rail }: { page: ListedPrivatePage; rail: boolean }) {
  return (
    <RailTip rail={rail} label={page.name}>
      <Link
        id={minePageLinkId(page.id)}
        to="/mine/$pageId"
        params={{ pageId: page.id }}
        state={(previous) => ({ ...previous, ...menuChoice })}
        {...sidebarLinkProps(false)}
      >
        {rail ? (
          // In the rail, the ring and the first character stand together for the page, centred as
          // an item's icon is.
          <span className={classes.mineRail} aria-hidden="true">
            <PrivateRing />
            {firstCharacter(page.name)}
          </span>
        ) : (
          <span className={classes.mineRing}>
            <PrivateRing />
          </span>
        )}
        {rail ? (
          <VisuallyHidden>{page.name}</VisuallyHidden>
        ) : (
          <span className={classes.minePageName}>{page.name}</span>
        )}
      </Link>
    </RailTip>
  );
}

// How many pages Mine shows before the rest fold behind Show all.
const mineFirst = 8;

// Show all's control: its words in the full sidebar, a ⋯ named by them in the rail.
function ShowAllControl({
  open,
  count,
  rail,
  onFlip,
}: {
  open: boolean;
  count: number;
  rail: boolean;
  onFlip: () => void;
}) {
  const words = showAllWords(open, count);
  return (
    <RailTip rail={rail} label={words}>
      <UnstyledButton
        className={
          rail
            ? classes.link
            : [classes.more, foldedNoteClasses.control].join(" ")
        }
        aria-expanded={open}
        onClick={onFlip}
      >
        {rail ? (
          <>
            <Icon name="more" />
            <VisuallyHidden>{words}</VisuallyHidden>
          </>
        ) : (
          words
        )}
      </UnstyledButton>
    </RailTip>
  );
}

export function MineSection({
  rail,
  permissions,
}: {
  rail: boolean;
  permissions: readonly Permission[];
}) {
  const pages = useQuery(privatePagesQuery);
  const listed = pages.data ?? [];
  const matchRoute = useMatchRoute();
  const isCurrent = (page: ListedPrivatePage) =>
    matchRoute({
      to: "/mine/$pageId",
      params: { pageId: page.id },
      ...currentWhen(false),
    }) !== false;
  const [open, setOpen] = useState(false);
  const { folded, lastPage } = useFolds();
  // Folded, Mine keeps its last page shown even when it is past the first few.
  const kept = (page: ListedPrivatePage) =>
    isCurrent(page) || (folded("mine") && page.id === lastPage("mine"));
  const { shown, folds } = firstFewShown(listed, mineFirst, open, kept);
  const changes = useMineChanges();
  const placeOf = (pageId: string) =>
    listed.findIndex(({ id }) => id === pageId);
  // A page moved past the first few opens Show all, so it stays in sight with its link focused.
  const moveTo = (pageId: string, to: number) => {
    const page = listed[placeOf(pageId)];
    if (page === undefined || to < 0 || to >= listed.length) return;
    if (to >= mineFirst) setOpen(true);
    changes.move(page, to, minePageLinkId(page.id));
  };
  const [making, { open: startMaking, close }] = useDisclosure(false);
  const label = "New page";
  const reason =
    roomLeft(privatePageCaps.pages, listed.length) === 0
      ? tooManyPages
      : undefined;
  const { control, line } = useTurnedOff(
    reason,
    rail ? HiddenReasonLine : SidebarReasonLine,
  );
  const button = (
    <UnstyledButton className={classes.link} onClick={startMaking} {...control}>
      <Icon name="plus" />
      {rail ? <VisuallyHidden>{label}</VisuallyHidden> : <span>{label}</span>}
    </UnstyledButton>
  );
  return (
    <>
      <SidebarGroup
        section="mine"
        label={mineLabel}
        rail={rail}
        entries={shown.map((page) => ({
          key: page.id,
          current: isCurrent(page),
          node: <PageItem page={page} rail={rail} />,
        }))}
        moving={{
          move: (pageId, to) => {
            moveTo(pageId, placeOf(to));
          },
          step: (pageId, by) => {
            moveTo(pageId, placeOf(pageId) + by);
          },
        }}
        after={
          <>
            {folds && (
              <ShowAllControl
                open={open}
                count={listed.length}
                rail={rail}
                onFlip={() => {
                  setOpen((was) => !was);
                }}
              />
            )}
            <RailTip rail={rail} label={reason ?? label}>
              {/* A turned-off control takes no pointer, so its tip shows from around it. */}
              {reason === undefined ? button : <div>{button}</div>}
            </RailTip>
            {line}
          </>
        }
      />
      <NewPageDialog
        opened={making}
        pages={listed}
        permissions={permissions}
        onClose={close}
      />
    </>
  );
}

// The top bar's place on a page under Mine: the section and the page's name, once read.
export function useMinePlace(
  pathname: string,
  permissions: readonly Permission[],
): { section: string; label: string } | undefined {
  const pageId =
    showsMine(permissions) && pathname.startsWith(minePrefix)
      ? pathname.slice(minePrefix.length)
      : undefined;
  const pages = useQuery({
    ...privatePagesQuery,
    enabled: pageId !== undefined,
  });
  if (pageId === undefined) return undefined;
  const page = pages.data?.find(({ id }) => id === pageId);
  return page === undefined
    ? undefined
    : { section: mineLabel, label: page.name };
}
