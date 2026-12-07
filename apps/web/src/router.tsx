// SPDX-License-Identifier: Apache-2.0

// Fathom's pages and how to reach them, with what each page's address holds.

import type { QueryClient } from "@tanstack/react-query";
import {
  allChartLevels,
  approvableKinds,
  changesField,
  changesHiringPlan,
  changesLinesOn,
  changesValuesOn,
  plansReorganizations,
  chartLevelsSchema,
  classifiedFieldSchema,
  daySchema,
  draftsTabSchema,
  editsColumnsOf,
  editsField,
  historySearchLength,
  parseRecordKey,
  parseRecordLink,
  peopleViewChoices,
  personLengths,
  seesEmployment,
  seesHiringPlan,
  seesView,
  privateViewTable,
  sharesViews,
  showSchema,
  shownChoiceSchema,
} from "@fathom/shared";
import {
  createRoute,
  createRouter,
  getRouteApi,
  notFound,
  type RouterHistory,
} from "@tanstack/react-router";
import { useMemo } from "react";
import { z } from "zod";
import { AccountsPage } from "./accounts-page.tsx";
import { ApiError, notFoundStatus } from "./api.ts";
import { type KeptBeside, splitBeside } from "./note-address.ts";
import { PrivatePageScreen } from "./private-page.tsx";
import { privatePageQuery } from "./private-pages.ts";
import { RecordNotShown } from "./go-page.tsx";
import { HelpPageView } from "./help-page.tsx";
import { helpIndexPage, shownHelpPage } from "./help-pages.ts";
import { ChangeHistoryPage } from "./change-history-page.tsx";
import { draftsSeen } from "./draft-reading.ts";
import { DraftsPage } from "./drafts-page.tsx";
import { HistoryPage } from "./history-page.tsx";
import { MentionsPage } from "./mentions-page.tsx";
import { Home } from "./home.tsx";
import { ListsPage } from "./lists-page.tsx";
import { listKindSchema } from "./lists.ts";
import { OrgChartPage } from "./org-chart-page.tsx";
import { PlanningSettingsPage } from "./planning-settings-page.tsx";
import {
  chartAddressOf,
  chartChoiceKeys,
  type ChartSearch,
  chartViewSearch,
} from "./org-chart.ts";
import { SettingsPage } from "./settings-page.tsx";
import { DataClassesPage } from "./data-classes-page.tsx";
import { shownDay, today } from "./today.ts";
import { PeoplePage } from "./people-page.tsx";
import {
  capacityRoute,
  featureAssignmentsRoute,
  featuresRoute,
  activitiesRoute,
  projectsRoute,
  releasesRoute,
} from "./plan-routes.tsx";
import { followLink } from "./record-links.ts";
import { ShowOnLink } from "./show-on-link.tsx";
import { ServerProblem } from "./problems.tsx";
import { RolesPage } from "./roles-page.tsx";
import {
  editsFeatureTeams,
  fathomIdLength,
  linkedColumnSearch,
  opening,
  openOnLastView,
  reaching,
  rootRoute,
  shownOn,
  signedIn,
  signedInRoute,
  useLinkedColumn,
} from "./signed-in-route.tsx";
import { SignIn } from "./sign-in.tsx";
import {
  modeProps,
  tableModeSearch,
  viewProps,
  viewSearchSchema,
} from "./table-view.ts";

const people = getRouteApi("/signed-in/people");

// The org chart's address: the person found on it, by Employee ID, or by Fathom's own ID for a
// planned hire; the manager whose team alone is shown, by Fathom's own ID, or by Employee ID in an
// address made before; what the Draft menu shows; the person whose details are shown beside it;
// and the saved view the chart's view started from. An address from before feature teams were
// named `teams` still opens on them.
const chartAddressLength = Math.max(personLengths.employeeId, fathomIdLength);
const oldFeatureTeams = "feature-teams";
const chartSearch = z
  .object({
    person: z.string().max(chartAddressLength).optional().catch(undefined),
    team: z.string().max(chartAddressLength).optional().catch(undefined),
    show: showSchema.optional().catch(undefined),
    open: z.string().max(personLengths.employeeId).optional().catch(undefined),
    timeline: z.literal(true).optional().catch(undefined),
    // Which teams the chart draws: managers' teams, or, when chosen, feature teams.
    teams: z.literal("feature").optional().catch(undefined),
    departed: shownChoiceSchema.optional().catch(undefined),
    // The levels shown, when not the two the chart opens on.
    levels: z
      .union([
        z.literal(allChartLevels),
        z
          .number()
          .refine(
            (count) => chartLevelsSchema.safeParse(String(count)).success,
          ),
      ])
      .optional()
      .catch(undefined),
    view: z
      .union([z.uuid(), z.literal(oldFeatureTeams)])
      .optional()
      .catch(undefined),
    // The feature team whose details are shown beside the chart.
    featureTeam: z.uuid().optional().catch(undefined),
    // The day the chart is drawn as of, when not today.
    day: daySchema.optional().catch(undefined),
  })
  .transform(({ view, teams, ...search }): ChartSearch => ({
    ...search,
    teams: view === oldFeatureTeams ? "feature" : teams,
    view: view === oldFeatureTeams ? undefined : view,
  }));

// The Overview, where every role starts.
const homeRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/",
  component: Home,
});

// A table's view, and the record whose details are shown beside it, by its
// identifier: the address of Roles, and with a mode, of Accounts and a page under Mine.
const viewAndRecordSearch = viewSearchSchema.extend({
  open: z.uuid().optional().catch(undefined),
});

// The same, with whether the page shows its table or the table's timeline: the address of Accounts
// and a page under Mine, whose tables have dates.
const viewModeAndRecordSearch = viewAndRecordSearch.extend({
  mode: tableModeSearch,
});

const accountsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/accounts",
  validateSearch: viewModeAndRecordSearch,
  beforeLoad: (match) => {
    reaching("accounts")(match);
    openOnLastView(
      match,
      shownOn("accounts", match.search, [], match.search.mode),
    );
  },
  component: function Accounts() {
    const { user, permissions } = signedIn.useRouteContext();
    const navigate = accountsRoute.useNavigate();
    const { open, mode, ...search } = accountsRoute.useSearch();
    return (
      <AccountsPage
        user={user}
        canManage={permissions.includes("administration:edit")}
        canShareViews={sharesViews("accounts", permissions)}
        {...viewProps(search, (next, replace) => {
          void navigate({ search: { ...next, open, mode }, replace });
        })}
        open={open}
        onOpen={(next) => {
          void navigate({ search: { ...search, open: next, mode } });
        }}
        {...modeProps(mode, (next) => {
          void navigate({ search: { ...search, open, mode: next } });
        })}
      />
    );
  },
});

// A page under Mine: the table's view, and the row open beside it. A page nobody may read, its maker
// included, is not found, as a key's link to it is.
const privatePageRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/mine/$pageId",
  validateSearch: viewModeAndRecordSearch,
  beforeLoad: (match) => {
    reaching("mine")(match);
    // An address that names no page is not found, once its loader says so.
    if (!z.uuid().safeParse(match.params.pageId).success) return;
    openOnLastView(
      match,
      shownOn(
        privateViewTable(match.params.pageId),
        match.search,
        [],
        match.search.mode,
      ),
    );
  },
  loader: async ({ context, params }) => {
    const missing = notFound();
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to say so
    if (!z.uuid().safeParse(params.pageId).success) throw missing;
    try {
      await context.queryClient.query(privatePageQuery(params.pageId));
    } catch (error) {
      if (error instanceof ApiError && error.status === notFoundStatus) {
        // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to say so
        throw missing;
      }
      throw error;
    }
  },
  component: function PrivatePage() {
    const { pageId } = privatePageRoute.useParams();
    const { permissions } = signedIn.useRouteContext();
    const navigate = privatePageRoute.useNavigate();
    const { open, mode, ...shown } = privatePageRoute.useSearch();
    const { beside: notes, rest: search } = splitBeside(shown);
    return (
      <PrivatePageScreen
        key={pageId}
        pageId={pageId}
        permissions={permissions}
        {...viewProps(search, (next, replace) => {
          void navigate({ search: { ...next, open, ...notes, mode }, replace });
        })}
        {...modeProps(mode, (next) => {
          void navigate({ search: { ...search, open, ...notes, mode: next } });
        })}
        open={open}
        onOpen={(next) => {
          void navigate({ search: { ...search, open: next, ...notes, mode } });
        }}
      />
    );
  },
});

const rolesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/roles",
  validateSearch: viewAndRecordSearch,
  beforeLoad: (match) => {
    reaching("roles")(match);
    openOnLastView(match, shownOn("roles", match.search));
  },
  component: function Roles() {
    const { user, permissions, access } = signedIn.useRouteContext();
    const navigate = rolesRoute.useNavigate();
    const { open, ...search } = rolesRoute.useSearch();
    return (
      <RolesPage
        user={user}
        canEdit={permissions.includes("administration:edit")}
        dataClasses={access.dataClasses}
        canShareViews={sharesViews("roles", permissions)}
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

// Data classes' address: the table's view, and the item whose details are shown beside it, a
// column or list by its identifier, or a built-in detail by its own name.
const dataClassesSearch = viewSearchSchema.extend({
  open: z.union([z.uuid(), classifiedFieldSchema]).optional().catch(undefined),
});

const dataClassesRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/data-classes",
  validateSearch: dataClassesSearch,
  beforeLoad: (match) => {
    reaching("data-classes")(match);
    openOnLastView(match, shownOn("data-classes", match.search));
  },
  component: function DataClasses() {
    const { access, permissions } = signedIn.useRouteContext();
    const navigate = dataClassesRoute.useNavigate();
    const { open, ...search } = dataClassesRoute.useSearch();
    return (
      <DataClassesPage
        access={access}
        canShareViews={sharesViews("data-classes", permissions)}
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

const settingsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/settings",
  beforeLoad: reaching("settings"),
  component: function Settings() {
    const { timeZone, passwords, permissions } = signedIn.useRouteContext();
    return (
      <SettingsPage
        timeZone={timeZone}
        passwords={passwords}
        canEdit={permissions.includes("administration:edit")}
      />
    );
  },
});

// A history page's search, kept in the address; one too long, as a hand-edited address might
// have, is ignored.
const historySearch = z.object({
  search: z.string().max(historySearchLength).optional().catch(undefined),
});

const changesRoute = createRoute({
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

const draftsRoute = createRoute({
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

const historyRoute = createRoute({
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
const mentionsRoute = createRoute({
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

// The Lists page's address: its view, and which lists, with the list, if any, open in its side panel.
// One route, so opening and closing the panel keeps the rest of the page as it was.
const listsSearch = viewSearchSchema.extend({
  kind: listKindSchema.exclude(["all"]).optional().catch(undefined),
});

const listsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/lists/{-$listId}",
  validateSearch: listsSearch,
  beforeLoad: (match) => {
    reaching("lists")(match);
    openOnLastView(match, shownOn("lists", match.search));
  },
  component: function Lists() {
    const { permissions } = signedIn.useRouteContext();
    const navigate = listsRoute.useNavigate();
    const { kind, ...search } = listsRoute.useSearch();
    return (
      <ListsPage
        listId={listsRoute.useParams().listId}
        canEdit={permissions.includes("configuration:edit")}
        approves={approvableKinds(permissions)}
        seesPeople={permissions.includes("people:view")}
        permissions={permissions}
        canShareViews={sharesViews("lists", permissions)}
        {...viewProps(search, (next, replace) => {
          void navigate({ search: { ...next, kind }, replace });
        })}
        kind={kind ?? "all"}
        onKind={(next) => {
          void navigate({
            search: { ...search, kind: next === "all" ? undefined : next },
          });
        }}
      />
    );
  },
});

// The Planning settings page's address: what the Draft menu shows.
const planningSettingsRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/planning-settings",
  validateSearch: z.object({ show: showSchema.optional().catch(undefined) }),
  beforeLoad: opening("planning-settings"),
  component: function PlanningSettings() {
    const { permissions } = signedIn.useRouteContext();
    const navigate = planningSettingsRoute.useNavigate();
    return (
      <PlanningSettingsPage
        canEdit={permissions.includes("configuration:edit")}
        approves={approvableKinds(permissions)}
        show={planningSettingsRoute.useSearch().show ?? "both"}
        onShow={(show) => {
          void navigate({
            search: { show: show === "both" ? undefined : show },
            replace: true,
          });
        }}
      />
    );
  },
});

// People's address: its view, and the person whose details are shown beside it, by Employee ID.
const peopleSearch = viewSearchSchema.extend({
  column: linkedColumnSearch,
  open: z.string().max(personLengths.employeeId).optional().catch(undefined),
  day: daySchema.optional().catch(undefined),
  // Whether the shown person's timeline is open under their details.
  timeline: z.literal(true).optional().catch(undefined),
  mode: tableModeSearch,
  departed: shownChoiceSchema.optional().catch(undefined),
});

// The choices People keeps in its view, by their names in the address.
const peopleChoices = peopleViewChoices.keyof().options;

const peopleRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/people",
  validateSearch: peopleSearch,
  beforeLoad: (match) => {
    reaching("people")(match);
    openOnLastView(
      match,
      shownOn("people", match.search, peopleChoices, match.search.mode),
    );
  },
  component: function People() {
    const { permissions, access } = signedIn.useRouteContext();
    const navigate = people.useNavigate();
    const {
      open,
      day: asked,
      column,
      timeline,
      mode,
      ...shown
    } = people.useSearch();
    const { beside: notes, rest: search } = splitBeside(shown);
    const linkedColumn = useLinkedColumn(column, navigate);
    const otherDates = seesView("orgChartOtherDates", access);
    const futureDates = seesView("orgChartFutureDates", access);
    const day = shownDay(asked, { otherDates, futureDates });
    // Columns and planned hires are changed on today alone; people's managers change from another
    // day too, for roles that may date a change then.
    const onToday = day === undefined;
    return (
      <PeoplePage
        linkedColumn={linkedColumn}
        canEdit={permissions.includes("people:edit")}
        canEditHires={
          onToday &&
          permissions.includes("people:edit") &&
          changesHiringPlan(access)
        }
        approves={approvableKinds(permissions)}
        canEditColumns={onToday && editsColumnsOf(permissions, "people")}
        dates={
          otherDates
            ? {
                day,
                laterDays: futureDates,
                changes:
                  day !== undefined &&
                  (changesLinesOn(access, day, today()) ||
                    changesValuesOn(access, day, today())),
                changing:
                  day === undefined
                    ? []
                    : [
                        ...(changesLinesOn(access, day, today())
                          ? ["managerId"]
                          : []),
                        ...(changesValuesOn(access, day, today())
                          ? ["positionId", "isManager"]
                          : []),
                      ],
                onDay: (next) => {
                  void navigate({
                    search: { ...search, open, day: next, timeline, mode },
                  });
                },
              }
            : undefined
        }
        showDates={seesEmployment(access)}
        seesHiringPlan={seesHiringPlan(access)}
        {...viewProps(
          search,
          (next, replace) => {
            void navigate({
              search: { ...next, open, ...notes, day, timeline, mode },
              replace,
            });
          },
          peopleChoices,
        )}
        open={open}
        {...modeProps(mode, (next) => {
          void navigate({
            search: {
              ...search,
              open,
              ...notes,
              day,
              timeline,
              mode: next,
            },
          });
        })}
        timeline={{
          opened: timeline === true,
          onShow: (shown) => {
            void navigate({
              search: {
                ...search,
                open,
                ...notes,
                day,
                mode,
                timeline: shown ? true : undefined,
              },
            });
          },
        }}
        seesFeatureTeams={permissions.includes("feature-teams:view")}
        access={access}
        onOpen={(next, replace = false) => {
          void navigate({
            search: { ...search, day, open: next, ...notes, mode },
            replace,
          });
        }}
      />
    );
  },
});

const orgChartRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/org-chart",
  validateSearch: chartSearch,
  beforeLoad: (match) => {
    reaching("org-chart")(match);
    openOnLastView(
      match,
      shownOn("org-chart", chartViewSearch(match.search), chartChoiceKeys),
      chartAddressOf,
    );
  },
  component: function OrgChart() {
    const { permissions, access } = signedIn.useRouteContext();
    const navigate = orgChartRoute.useNavigate();

    const featureTeamEdits = useMemo(
      () => ({
        members: editsFeatureTeams(permissions),
        undated: editsFeatureTeams(permissions),
        dates: editsField(access, "featureTeamDates"),
      }),
      [permissions, access],
    );
    return (
      <OrgChartPage
        access={access}
        showDates={seesEmployment(access)}
        otherDates={seesView("orgChartOtherDates", access)}
        futureDates={seesView("orgChartFutureDates", access)}
        canEdit={permissions.includes("people:edit")}
        changesDates={changesField(access, "managerHistory")}
        plansLater={plansReorganizations(access)}
        featureTeamEdits={featureTeamEdits}
        canShareViews={sharesViews("org-chart", permissions)}
        seesFeatureTeams={permissions.includes("feature-teams:view")}
        search={orgChartRoute.useSearch()}
        onSearch={(search, replace) => {
          void navigate({ search, replace });
        }}
      />
    );
  },
});

// Help's index, open to every signed-in user, whatever their role.
const helpIndexRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/help",
  component: function HelpIndex() {
    return <HelpPageView page={helpIndexPage} />;
  },
});

// A Help page, open to every signed-in user, whatever their role; the index has its own address.
const helpRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/help/$page",
  loader: ({ params }) => {
    const page = shownHelpPage(params.page);
    // eslint-disable-next-line @typescript-eslint/only-throw-error -- the router's way to say so
    if (page === undefined) throw notFound();
    return page;
  },
  component: function Help() {
    return <HelpPageView page={helpRoute.useLoaderData()} />;
  },
});

const signInRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/sign-in",
  // A redirect that is not text, as a hand-edited address might have, is ignored.
  validateSearch: z.object({
    redirect: z.string().optional().catch(undefined),
    idle: z.boolean().optional().catch(undefined),
  }),
  component: function SignInPage() {
    const { redirect, idle } = signInRoute.useSearch();
    return <SignIn redirect={redirect} idle={idle === true} />;
  },
});

// A link to a record passes on the discussion it keeps open.
const keptBeside = ({
  search: { discussion, at },
}: {
  search: KeptBeside;
}): Partial<KeptBeside> => ({ discussion, at });

const goLinkRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/go/$kind/$keyNumber",
  loaderDeps: keptBeside,
  loader: async ({ context, params, deps }) =>
    followLink(
      context.queryClient,
      parseRecordLink(params.kind, params.keyNumber),
      `#${params.kind.toUpperCase()}-${params.keyNumber}`,
      deps,
    ),
  component: function GoLink() {
    return <RecordNotShown {...goLinkRoute.useLoaderData()} />;
  },
});

const goKeyRoute = createRoute({
  getParentRoute: () => signedInRoute,
  path: "/go/$key",
  loaderDeps: keptBeside,
  loader: async ({ context, params, deps }) =>
    followLink(
      context.queryClient,
      parseRecordKey(params.key),
      params.key,
      deps,
    ),
  component: function GoKey() {
    return <RecordNotShown {...goKeyRoute.useLoaderData()} />;
  },
});

const routeTree = rootRoute.addChildren([
  signedInRoute.addChildren([
    homeRoute,
    accountsRoute,
    privatePageRoute,
    rolesRoute,
    settingsRoute,
    dataClassesRoute,
    historyRoute,
    mentionsRoute,
    changesRoute,
    listsRoute,
    planningSettingsRoute,
    releasesRoute,
    projectsRoute,
    featuresRoute,
    activitiesRoute,
    peopleRoute,
    orgChartRoute,
    capacityRoute,
    featureAssignmentsRoute,
    draftsRoute,
    helpIndexRoute,
    helpRoute,
    goLinkRoute,
    goKeyRoute,
  ]),
  signInRoute,
]);

export function createAppRouter(
  queryClient: QueryClient,
  history: RouterHistory,
) {
  return createRouter({
    routeTree,
    context: { queryClient },
    history,
    defaultErrorComponent: ServerProblem,
    defaultStructuralSharing: true,
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>;
  }
}
