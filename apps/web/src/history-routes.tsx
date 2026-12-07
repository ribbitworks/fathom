// SPDX-License-Identifier: Apache-2.0

// History's routes: Drafts, Change history, Access history and Mentions, with what each address
// holds.

import {
  draftsTabSchema,
  historySearchLength,
  sharesViews,
} from "@fathom/shared";
import { createRoute } from "@tanstack/react-router";
import { z } from "zod";
import { ChangeHistoryPage } from "./change-history-page.tsx";
import { draftsSeen } from "./draft-reading.ts";
import { DraftsPage } from "./drafts-page.tsx";
import { HistoryPage } from "./history-page.tsx";
import { MentionsPage } from "./mentions-page.tsx";
import { ShowOnLink } from "./show-on-link.tsx";
import {
  openOnLastView,
  reaching,
  shownOn,
  signedIn,
  signedInRoute,
  viewAndRecordSearch,
} from "./signed-in-route.tsx";
import { viewProps, viewSearchSchema } from "./table-view.ts";

// A history page's search, kept in the address; one too long, as a hand-edited address might
// have, is ignored.
const historySearch = z.object({
  search: z.string().max(historySearchLength).optional().catch(undefined),
});

export const changesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/changes",
  validateSearch: historySearch,
  beforeLoad: reaching("changes"),
  component: function Changes() {
    const navigate = changesRoute.useNavigate();
    return (
      <ChangeHistoryPage
        search={changesRoute.useSearch().search ?? ""}
        onSearch={(search, replace) => {
          void navigate({ search: { search: search || undefined }, replace });
        }}
      />
    );
  },
});

// Drafts, for those who see the data they change, with the table's view in the address, its tab,
// and the draft whose details are shown beside it; Approvers approve and reject here those of the
// areas their role approves.
const draftRowLength = 100;
const draftsSearch = viewSearchSchema.extend({
  tab: draftsTabSchema.optional().catch(undefined),
  open: z.string().max(draftRowLength).optional().catch(undefined),
});

export const draftsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/drafts",
  validateSearch: draftsSearch,
  beforeLoad: (match) => {
    reaching("drafts")(match);
    openOnLastView(match, shownOn("drafts", match.search, ["tab"]));
  },
  component: function Drafts() {
    const { permissions, access } = signedIn.useRouteContext();
    const navigate = draftsRoute.useNavigate();
    const { open, ...search } = draftsRoute.useSearch();
    return (
      <DraftsPage
        {...draftsSeen(permissions, access)}
        canShareViews={sharesViews("drafts", permissions)}
        {...viewProps(
          search,
          (next, replace) => {
            // A draft's details stay open while its tab does.
            const kept = next.tab === search.tab ? open : undefined;
            void navigate({ search: { ...next, open: kept }, replace });
          },
          ["tab"],
        )}
        open={open}
        onOpen={(next, replace = false) => {
          void navigate({ search: { ...search, open: next }, replace });
        }}
        recordLink={(place) => <ShowOnLink place={place} access={access} />}
      />
    );
  },
});

export const historyRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/history",
  validateSearch: historySearch,
  beforeLoad: reaching("history"),
  component: function AccessHistory() {
    const navigate = historyRoute.useNavigate();
    return (
      <HistoryPage
        search={historyRoute.useSearch().search ?? ""}
        onSearch={(search, replace) => {
          void navigate({ search: { search: search || undefined }, replace });
        }}
      />
    );
  },
});

// Every account has its own mentions, so the page opens to all.
export const mentionsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/mentions",
  validateSearch: viewAndRecordSearch,
  component: function Mentions() {
    const navigate = mentionsRoute.useNavigate();
    const { open, ...search } = mentionsRoute.useSearch();
    return (
      <MentionsPage
        {...viewProps(search, (next, replace) => {
          void navigate({ search: { ...next, open }, replace });
        })}
        open={open}
        onOpen={(next) => {
          void navigate({ search: { ...search, open: next } });
        }}
      />
    );
  },
});
