// SPDX-License-Identifier: Apache-2.0

// The routes every page sits under, and what the pages' routes share: checking who may open a page,
// opening a page on its last view, taking a linked column out of the address, and an open note or a
// file's preview.

import type { QueryClient } from "@tanstack/react-query";
import {
  type ClassAccess,
  type GuardedPage,
  opensWith,
  pageNeeds,
  reaches,
  type Permission,
  viewPageOf,
  type ViewTable,
} from "@fathom/shared";
import {
  createRootRouteWithContext,
  createRoute,
  getRouteApi,
  notFound,
  redirect,
  useNavigate,
} from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";
import {
  accountSettingsQuery,
  readAccountSettings,
} from "./account-settings.ts";
import { FirstPasswordChange } from "./change-password.tsx";
import { Layout } from "./layout.tsx";
import {
  lastViewAddress,
  lastViewsQuery,
  readLastViews,
  menuChoiceSchema,
  opensLastView,
  type Shown,
} from "./last-views.ts";
import {
  besideAddress,
  besideSearch,
  type KeptBeside,
  noteSearch,
  type OpenNoteAddress,
  OpenDiscussionContext,
  OpenNoteContext,
  TableNoteContext,
} from "./note-address.ts";
import { PageNotFound } from "./problems.tsx";
import { savedViewDay } from "./saved-views.tsx";
import { readAhead } from "./read-ahead.ts";
import type { LinkedColumn } from "./record-table.ts";
import { sessionQuery } from "./session.ts";
import { viewOfAddress, type ViewSearch } from "./table-view.ts";
import { setTimeZone, setWorkingDays } from "./today.ts";

export const rootRoute = createRootRouteWithContext<{
  queryClient: QueryClient;
}>()({
  notFoundComponent: PageNotFound,
});

// The signed-in user and their permissions, as the signed-in routes check them below.
export const signedIn = getRouteApi("/signed-in");

export const fathomIdLength = 36;

// Pages only for users whose access opens them; anyone else is told there is no such page.
export function opening(page: GuardedPage) {
  return ({ context }: { context: { access: ClassAccess } }) => {
    // The page is always one of the fixed pages.
    // eslint-disable-next-line security/detect-object-injection
    if (!opensWith(pageNeeds[page], context.access)) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to say so
      throw notFound();
    }
  };
}

// Pages only for users with a permission that would open them; anyone else is told there is no such
// page.
export function reaching(page: GuardedPage) {
  return ({ context }: { context: { permissions: Permission[] } }) => {
    // The page is always one of the fixed pages.
    // eslint-disable-next-line security/detect-object-injection
    if (!reaches(pageNeeds[page], context.permissions)) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to say so
      throw notFound();
    }
  };
}

// What an address can name to open on its tab: a record, a column, or a note in a record's cell.
const itemKeys = new Set(["open", "column", "tableNote"]);

const namesItem = (search: object): boolean =>
  Object.entries(search).some(
    ([key, value]) => itemKeys.has(key) && value !== undefined,
  );

// Opens a page on its last view when its address names no view, before the page is drawn, so it
// isn't drawn first as it opens by default, and on the day or month a saved view keeps, as applying
// it does. The address keeps the view's choices, and a page's tab, under names of its own, which
// `addressOf` gives. The menu's mark is always taken out of the history, so going back to the page
// later shows what it showed then.
export async function openOnLastView(
  {
    context,
    search,
    cause,
    location,
  }: {
    context: { queryClient: QueryClient };
    search: object;
    cause: string;
    location: { state: unknown };
  },
  shown: Shown,
  addressOf: (
    address: ViewSearch & Record<string, unknown>,
    table: ViewTable,
  ) => object = (address) => address,
): Promise<void> {
  const fromMenu = menuChoiceSchema.safeParse(location.state).success;
  if (!opensLastView(cause, fromMenu)) return;
  const views = context.queryClient.getQueryData(lastViewsQuery.queryKey);
  const restored = lastViewAddress(
    shown,
    views?.[viewPageOf(shown.table)],
    namesItem(search),
  );
  if (restored === undefined && !fromMenu) return;
  const { view } = restored?.address ?? {};
  const day =
    restored !== undefined && typeof view === "string"
      ? await savedViewDay(restored.table, view)
      : undefined;
  // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to redirect
  throw redirect({
    to: ".",
    search:
      restored === undefined
        ? search
        : {
            ...search,
            ...addressOf(
              day === undefined
                ? restored.address
                : { ...restored.address, day },
              restored.table,
            ),
          },
    replace: true,
  });
}

// The view a page's address shows, as its last view is kept.
export const shownOn = <Search extends ViewSearch>(
  table: ViewTable,
  search: Search,
  choiceKeys: readonly (keyof Search & string)[] = [],
  mode?: string,
): Shown => ({
  table,
  view: viewOfAddress(search, choiceKeys),
  applied: search.view,
  mode,
});

// The page each client last checked the session for.
const checkedPage = new WeakMap<QueryClient, string>();

// The session, checked afresh on every change of page, so one that has ended is noticed, and kept while
// the page stays, since typing in a search changes its address at every key.
async function sessionFor(queryClient: QueryClient, page: string) {
  const last = queryClient.getQueryData(sessionQuery.queryKey);
  // One that asks for a new password is never kept, since changing it ends that.
  const kept =
    checkedPage.get(queryClient) === page && last?.mustChangePassword === false
      ? last
      : undefined;
  try {
    const session = await queryClient.query({
      ...sessionQuery,
      staleTime: kept === undefined ? 0 : Infinity,
    });
    checkedPage.set(queryClient, page);
    return session;
  } catch (problem) {
    // A check that fails never takes the page away; one that finds the session ended answers with none.
    if (kept !== undefined) return kept;
    throw problem;
  }
}

// A note, or a discussion, kept in the page's address, and how another is kept there in its place.
function useAddressIn(
  note: string | undefined,
  searchFor: (next: string | undefined) => Partial<KeptBeside>,
): OpenNoteAddress {
  const navigate = useNavigate();
  return useMemo(
    () => ({
      note,
      onNote: (next, replace) => {
        void navigate({
          to: ".",
          search: (shown) => ({ ...shown, ...searchFor(next) }),
          replace,
        });
      },
    }),
    [note, searchFor, navigate],
  );
}

const tableNoteSearch = (tableNote: string | undefined) => ({ tableNote });

// Another discussion opens at its newest message.
const discussionSearch = (discussion: string | undefined) => ({
  discussion,
  at: undefined,
});

export const signedInRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "signed-in",
  // The notes open beside any page, which every page keeps in its address.
  validateSearch: noteSearch,
  beforeLoad: async ({ context, location }) => {
    // Read before the first page shows, so it opens on its last view at once, and the sidebar with
    // its folds; without them, every page opens on its default and every section open.
    const lastViewsRead = readAhead(
      context.queryClient,
      lastViewsQuery,
      readLastViews,
    );
    const settingsRead = readAhead(
      context.queryClient,
      accountSettingsQuery,
      readAccountSettings,
    );
    const session = await sessionFor(context.queryClient, location.pathname);
    if (session === null) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to redirect
      throw redirect({ to: "/sign-in", search: { redirect: location.href } });
    }
    if (session.mustChangePassword && location.pathname !== "/") {
      // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to redirect
      throw redirect({ to: "/", replace: true });
    }
    // Every page works out today in Fathom's time zone, as the session has it now.
    setTimeZone(session.settings.timeZone);
    setWorkingDays(session.settings.workingDays);
    await Promise.all([lastViewsRead(), settingsRead()]);
    return {
      user: session.user,
      role: session.role,
      roles: session.roles,
      permissions: session.permissions,
      access: {
        permissions: session.permissions,
        dataClasses: session.settings.dataClasses,
      },
      mustChangePassword: session.mustChangePassword,
      timeZone: session.settings.timeZone,
      passwords: session.settings.passwords,
    };
  },
  component: function SignedIn() {
    const {
      user,
      role,
      roles,
      permissions,
      access,
      mustChangePassword,
      passwords,
    } = signedIn.useRouteContext();
    const { note, tableNote, file, discussion, at } = signedIn.useSearch();
    const openNote = useAddressIn(besideAddress({ note, file }), besideSearch);
    const tableNoteAddress = useAddressIn(tableNote, tableNoteSearch);
    const discussionNote = useAddressIn(discussion, discussionSearch);
    const discussionAddress = useMemo(
      () => ({ ...discussionNote, at }),
      [discussionNote, at],
    );
    if (mustChangePassword) {
      return <FirstPasswordChange rules={passwords.rules} owner={user} />;
    }
    return (
      <OpenNoteContext value={openNote}>
        <TableNoteContext value={tableNoteAddress}>
          <OpenDiscussionContext value={discussionAddress}>
            <Layout
              user={user}
              role={role}
              roles={roles}
              permissions={permissions}
              dataClasses={access.dataClasses}
              passwordRules={passwords.rules}
            />
          </OpenDiscussionContext>
        </TableNoteContext>
      </OpenNoteContext>
    );
  },
});

// An added column a link opens, taken out of the address at once, since a menu isn't kept there,
// and kept until the table has opened its menu, then let go, so drawing the table again, as
// switching to the Board and back does, doesn't open it again.
export const linkedColumnSearch = z.uuid().optional().catch(undefined);

export function useLinkedColumn<Search extends { column?: string | undefined }>(
  column: string | undefined,
  navigate: (options: {
    search: (shown: Search) => Search;
    replace: boolean;
  }) => Promise<void>,
  // The page's tab the link opened, which alone has the column.
  tab?: string,
): LinkedColumn | undefined {
  const [linked, setLinked] = useState(
    column === undefined ? undefined : { key: column, tab },
  );
  const dropped = useRef(false);
  useEffect(() => {
    if (column === undefined || dropped.current) return;
    dropped.current = true;
    void navigate({
      search: (shown) => ({ ...shown, column: undefined }),
      replace: true,
    });
  }, [column, navigate]);
  return linked === undefined || linked.tab !== tab
    ? undefined
    : {
        key: linked.key,
        onOpened: () => {
          setLinked(undefined);
        },
      };
}

// Whether a role may draft changes to feature teams, which needs seeing the people on them.
export const editsFeatureTeams = (permissions: readonly string[]) =>
  permissions.includes("people:view") &&
  permissions.includes("feature-teams:edit");
