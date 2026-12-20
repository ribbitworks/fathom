// SPDX-License-Identifier: Apache-2.0

// The Org chart page: the reporting lines, each person under their manager, as of today or another
// day, with drafts drawn beside the live chart, and a person's details beside it.

import {
  allChartLevels,
  type ClassAccess,
  type FeatureTeams,
  mayDateLineChange,
  mayDateChange,
  type Person,
  seesPeopleOverTime,
} from "@fathom/shared";
import {
  Alert,
  Anchor,
  Button,
  Group,
  Loader,
  Stack,
  Text,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ReactFlowProvider } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo, useState } from "react";
import { useFeatureTeamActions } from "./feature-team-actions.ts";
import {
  type FeatureTeamEdits,
  FeatureTeamPanel,
  featureTeamPanelId,
  noFeatureTeamEdits,
} from "./feature-team-panel.tsx";
import { featureTeamsMenuId, FeatureTeamsList } from "./feature-teams-list.tsx";
import {
  featureTeamPeople,
  featureTeamsQueryOn,
  teamCardPeople,
} from "./feature-teams.ts";
import { Chart } from "./org-chart-canvas.tsx";
import { cardLinkId } from "./org-chart-cards.tsx";
import { DateControl } from "./date-control.tsx";
import { tablePageClasses } from "./page-styles.ts";
import { departedShown } from "./org-chart-link.ts";
import {
  chartPeople,
  chartAddressOf,
  chartChoiceKeys,
  type ChartSearch,
  chartViewSearch,
  chartDays,
  detailsOpened,
  drawsSameChart,
  hiresRemoved,
  leadOf,
  type OrgTree,
  orgChartQuery,
  orgChartQueryOn,
  reportColours,
  teamOf,
  treeOf,
} from "./org-chart.ts";
import { opensUnfocused } from "./details-focus.ts";
import { focusFoundSoon, focusSoon, nowhere } from "./focus.ts";
import { ModeSwitch, PageHeader, pageHeadingId } from "./page-header.tsx";
import { personUpdate } from "./person-change.ts";
import {
  usePersonDiscussion,
  usePersonNotes,
  useShownId,
} from "./person-editing.tsx";
import { useDiscardQuestion } from "./discard-question.tsx";
import { DiscussionProvider } from "./discussion-row.tsx";
import { useLeavingForms } from "./leaving-forms.ts";
import { afterNote } from "./note-editing.tsx";
import { departedChoice, departedOffered } from "./people-departed.ts";
import { PersonPanel, personPanelId } from "./person-panel.tsx";
import { usePersonTimeline } from "./person-timeline.tsx";
import { usePeopleColumnWords } from "./people-column-words.ts";
import { type PeopleData, peopleQuery, withSavedPeople } from "./people.ts";
import { undoOffered, useSaving } from "./saving.ts";
import { changesOf, PageChanges } from "./saves-settled.ts";
import { useNarrow, WithSidePanel } from "./side-panel.tsx";
import { DraftView } from "./status-mark.tsx";
import { useSavedViews } from "./saved-views.tsx";
import { emptyView, viewProps } from "./table-view.ts";
import { type PageParts, ViewsMenu } from "./views-menu.tsx";
import { today } from "./today.ts";

// What a view keeps of the chart's own choices, as the Save view dialog names them, the team shown
// alone by its manager, found on the whole chart.
const chartParts =
  (everyone: OrgTree): PageParts =>
  ({ choices = {} }) => {
    const { teams, levels, team } = choices;
    const lead = leadOf(everyone, typeof team === "string" ? team : undefined);
    return [
      ...(teams === "feature"
        ? [{ name: "Teams", value: "Feature teams" }]
        : []),
      ...(typeof levels === "string"
        ? [
            {
              name: "Levels",
              value: levels === allChartLevels ? "All" : levels,
            },
          ]
        : []),
      ...(lead === undefined
        ? []
        : [
            { name: "Shown alone", value: `The team of ${lead.preferredName}` },
          ]),
    ];
  };

// On another day, only what takes effect from it is changed: renaming, colouring and removing a team
// do not.
const undatedChangesLeftOut = (edits: FeatureTeamEdits): FeatureTeamEdits => ({
  ...edits,
  undated: false,
});

const chartModes = [
  { value: "reporting", label: "Reporting teams" },
  { value: "feature-teams", label: "Feature teams" },
] as const;

export function OrgChartPage({
  search,
  onSearch,
  access,
  showDates = false,
  otherDates = true,
  futureDates = true,
  canEdit = false,
  changesDates = false,
  plansLater = false,
  featureTeamEdits = noFeatureTeamEdits,
  canShareViews = false,
  seesFeatureTeams = false,
}: {
  featureTeamEdits?: FeatureTeamEdits;
  canShareViews?: boolean;
  // Whether the role sees feature teams: their chart, and a person's in their details and timeline.
  seesFeatureTeams?: boolean;
  search: ChartSearch;
  // What the role sees, which decides the discussions it reads.
  access: ClassAccess;
  // Whether the reader may change people, in a person's details, and their teams' names and colours.
  canEdit?: boolean;
  // Whether the reader may change Personal details, which dating a change earlier needs.
  changesDates?: boolean;
  // Whether the reader may plan changes of manager for a later day.
  plansLater?: boolean;
  // Whether the reader sees Personal details, such as dates, in a person's details.
  showDates?: boolean;
  // Whether the role sees the chart on other dates, and on future ones, which need classes of data
  // beyond General.
  otherDates?: boolean;
  futureDates?: boolean;
  onSearch: (search: ChartSearch, replace: boolean) => void;
}) {
  const featureView = seesFeatureTeams && search.teams === "feature";
  const { day, peopleDay } = chartDays(
    search.day,
    {
      otherDates,
      futureLines: futureDates,
      featureTeams: featureView,
    },
    today(),
  );
  // Feature teams and reporting lines change from the day shown for those who may date changes
  // then; people's other details change only today.
  const dated = day !== undefined;
  const linesChangeOnDay =
    day !== undefined &&
    canEdit &&
    mayDateLineChange(day, today(), { changesDates, plansLater });
  const changesOnDay =
    day !== undefined &&
    (featureView
      ? featureTeamEdits.leads &&
        mayDateChange(featureTeamEdits.dates, day, today())
      : linesChangeOnDay);
  const fixedDay = dated && !changesOnDay;
  const departedOn = search.departed === "shown";
  const query = useQuery(
    orgChartQueryOn(peopleDay, departedOn ? { departed: "shown" } : {}),
  );
  const narrow = useNarrow();
  const [controlsPlace, setControlsPlace] = useState<HTMLElement | null>(null);
  // A person's details, and a note of theirs or their discussion, beside the chart.
  const notes = usePersonNotes();
  const discussion = usePersonDiscussion(access);
  const people = useQuery(peopleQuery);
  const shownId = useShownId(search.open, people.data?.people);
  const note = notes.note(shownId);
  const discussed = discussion.panel(shownId);
  const question = useDiscardQuestion();
  // Showing someone else's details, or none, while a note or message is being written asks first.
  const { leave } = useLeavingForms([discussion.leaving], notes, question.ask);
  // A timeline is of the person whose details it is under, so closes as they change, as on People.
  const moveWithoutAsking = (next: ChartSearch, replace: boolean) => {
    onSearch(
      next.open === search.open ? next : { ...next, timeline: undefined },
      replace,
    );
  };
  const go = (next: ChartSearch, replace: boolean, then?: () => void) => {
    const moved = () => {
      moveWithoutAsking(next, replace);
      then?.();
    };
    if (next.open !== search.open) {
      leave(moved);
      return;
    }
    if (drawsSameChart(search, next)) {
      moved();
      return;
    }
    // Any other change to the chart closes a note, so asks about it alone: a message being written
    // stays, since its person does.
    afterNote(notes, question.ask, moved);
  };
  const teamsQuery = useQuery({
    ...featureTeamsQueryOn(day),
    enabled: featureView,
  });
  // Also read only for the moment another day's data stays on screen while today's loads.
  const readOnly =
    fixedDay || query.isPlaceholderData || teamsQuery.isPlaceholderData;
  const show = readOnly ? "live" : (search.show ?? "both");
  const [creating, setCreating] = useState(false);
  const now = today();
  const drawnOn = day ?? now;
  const everyone = useMemo(() => {
    if (query.data === undefined) return undefined;
    if (!featureView) {
      return treeOf(chartPeople(query.data, show, drawnOn));
    }
    return teamsQuery.data === undefined
      ? undefined
      : treeOf(
          featureTeamPeople(
            teamsQuery.data.teams,
            teamCardPeople(query.data),
            show,
            drawnOn,
            now,
          ),
        );
  }, [query.data, show, featureView, teamsQuery.data, drawnOn, now]);
  // Show departed adds to the reporting chart alone.
  const departedChoices =
    featureView || query.data === undefined
      ? []
      : departedOffered(
          query.data.departed ?? 0,
          departedChoice.turned(emptyView, departedOn),
        );
  const details = useMemo(
    () => detailsOpened(everyone?.people.values() ?? [], people.data?.people),
    [everyone, people.data],
  );
  const lead =
    everyone === undefined ? undefined : leadOf(everyone, search.team);
  // The chart's view, from the address, as any page's is; what isn't part of it stays as it is.
  const { view, applied, onView, onApply } = viewProps(
    // A team shown alone is kept in a view by its lead's own ID, though an old address names them
    // by Employee ID, and one not on the chart is no part of it.
    chartViewSearch({ ...search, team: lead?.id }),
    (next, replace) => {
      // The rest of the address stays, the note beside the details included.
      go({ ...search, ...chartAddressOf(next) }, replace);
    },
    chartChoiceKeys,
  );
  const views = useSavedViews({
    table: "org-chart",
    within: orgChartQuery.queryKey,
    view,
    applied,
    onApply,
    canShare: canShareViews,
    time: otherDates
      ? { kept: "day", shown: () => day ?? today(), asked: day, today: today() }
      : undefined,
  });
  const { save, undoable } = useSaving<PeopleData, Person>({
    queryKey: peopleQuery.queryKey,
    merge: withSavedPeople,
    removed: "Someone else has removed this. The people have been refreshed.",
    blocked: views.opened,
    refreshes: [orgChartQuery.queryKey],
  });
  const openTeam = (id: string | undefined, then?: () => void) => {
    go({ ...search, person: undefined, featureTeam: id }, false, () => {
      setCreating(false);
      then?.();
    });
  };
  // A team just added shows at once, asking nothing, since the note is left as it is.
  const teamActions = useFeatureTeamActions((id) => {
    const form = document.getElementById(featureTeamPanelId);
    const focused = document.activeElement;
    if (focused !== document.body && form?.contains(focused) !== true)
      opensUnfocused(id);
    setCreating(false);
    moveWithoutAsking({ ...search, person: undefined, featureTeam: id }, false);
  }, views.opened);
  const openedTeam = teamsQuery.data?.teams.find(
    ({ id }) => id === search.featureTeam,
  );
  // Live only is read only, as on tables, managers' teams are not changed on the feature team chart,
  // and team names and colours, which take no date, change only today.
  const editsTeams = show === "live" || featureView || dated ? false : canEdit;
  const tree = useMemo(
    () =>
      everyone === undefined || lead === undefined
        ? everyone
        : teamOf(everyone, lead.id),
    [everyone, lead],
  );
  const colours = useMemo(
    () => (everyone === undefined ? new Map() : reportColours(everyone)),
    [everyone],
  );
  const showPerson = (employeeId: string) => {
    go({ ...search, open: employeeId, person: employeeId }, false);
  };
  const dayChoice = otherDates
    ? {
        laterDays: featureView || futureDates,
        onDay: (next: string | undefined) => {
          setCreating(false);
          moveWithoutAsking({ ...search, day: next }, false);
        },
      }
    : undefined;
  const columnWords = usePeopleColumnWords(people.data);
  const personTimeline = usePersonTimeline({
    people: people.data?.people,
    shown: people.data?.people.find(({ id }) => id === shownId),
    shownOn: peopleDay,
    opened: search.timeline === true,
    onShow: (opened) => {
      go({ ...search, timeline: opened ? true : undefined }, false);
    },
    showDates,
    seesFeatureTeams,
    dates: dayChoice,
    leave,
    showRecord: showPerson,
    open: search.open,
    narrow,
    columnWords,
  });
  const dateRow = dayChoice !== undefined && (
    <DateControl
      day={day}
      laterDays={dayChoice.laterDays}
      onDay={(next) => {
        leave(() => {
          dayChoice.onDay(next);
        });
      }}
    />
  );
  return (
    <DiscussionProvider value={discussion.opening}>
      <PageChanges value={changesOf(peopleQuery.queryKey)}>
        <DraftView show={show}>
          <Stack gap="md" className={tablePageClasses.tablePage}>
            <PageHeader
              title="Org chart"
              beside={
                seesFeatureTeams && (
                  <ModeSwitch
                    label="Teams drawn"
                    modes={chartModes}
                    mode={featureView ? "feature-teams" : "reporting"}
                    onMode={(mode) => {
                      // The person found, or whose details are open, stays found, so the chart
                      // starts at them.
                      go(
                        {
                          show: search.show,
                          open: search.open,
                          person: search.person ?? search.open,
                          timeline: search.timeline,
                          day: search.day,
                          levels: search.levels,
                          departed: search.departed,
                          view: search.view,
                          ...(mode === "feature-teams"
                            ? { teams: "feature" as const }
                            : {}),
                        },
                        false,
                      );
                    }}
                  />
                )
              }
              action={
                lead !== undefined && (
                  <Group gap="sm">
                    <Text size="sm">
                      Only the team of {lead.preferredName} is shown.
                    </Text>
                    <Button
                      variant="default"
                      onClick={() => {
                        go(
                          {
                            person: search.person,
                            show: search.show,
                            open: search.open,
                            timeline: search.timeline,
                            day: search.day,
                            levels: search.levels,
                            departed: search.departed,
                            view: search.view,
                          },
                          false,
                        );
                      }}
                    >
                      Show everyone
                    </Button>
                  </Group>
                )
              }
            />
            {query.isPending || (featureView && teamsQuery.isPending) ? (
              <Loader role="status" aria-label="Loading" />
            ) : query.isError ||
              tree === undefined ||
              everyone === undefined ? (
              <div>
                {dateRow}
                <Alert color="red" role="alert">
                  <Group justify="space-between">
                    Fathom could not load the org chart.
                    <Button
                      variant="light"
                      color="red"
                      size="xs"
                      onClick={() => {
                        void query.refetch();
                        if (featureView) void teamsQuery.refetch();
                      }}
                    >
                      Try again
                    </Button>
                  </Group>
                </Alert>
              </div>
            ) : tree.people.size === 0 && !featureView ? (
              <div>
                {dateRow}
                <Text c="dimmed">Nobody is on the org chart yet.</Text>
              </div>
            ) : (
              <WithSidePanel
                bar={
                  <Stack gap="sm" mb="sm">
                    <div ref={setControlsPlace} />
                    {dateRow}
                  </Stack>
                }
                storageKey="fathom-table-panel-width"
                panels={personTimeline.stacked([
                  ...(search.open !== undefined
                    ? [
                        {
                          key: "person",
                          id: personPanelId,
                          name: "details",
                          node: (
                            <PersonPanel
                              shownOn={peopleDay}
                              employeeId={search.open}
                              teams={
                                featureView ? "feature-teams" : "reporting"
                              }
                              show={show}
                              showDates={showDates}
                              showReportingSince={seesPeopleOverTime(access)}
                              seesFeatureTeams={seesFeatureTeams}
                              narrow={narrow}
                              elsewhere={(person) => (
                                <Anchor
                                  size="sm"
                                  renderRoot={(props) => (
                                    <Link
                                      {...props}
                                      to="/people"
                                      search={{
                                        search: person.employeeId,
                                        ...departedShown(person, today()),
                                      }}
                                    />
                                  )}
                                >
                                  Show in People
                                </Anchor>
                              )}
                              onPerson={showPerson}
                              timeline={personTimeline.details}
                              onFollow={(employeeId) => {
                                onSearch({ ...search, open: employeeId }, true);
                              }}
                              notes={notes}
                              changesFrom={linesChangeOnDay ? day : undefined}
                              onChange={
                                canEdit &&
                                !readOnly &&
                                (!dated || linesChangeOnDay)
                                  ? (person, change, saving) => {
                                      save({
                                        ...personUpdate(
                                          person,
                                          change,
                                          person.preferredName,
                                          today(),
                                        ),
                                        onSaved: undoOffered(undoable, saving),
                                      });
                                    }
                                  : undefined
                              }
                              onClose={() => {
                                const open = (
                                  search.open as string
                                ).toLowerCase();
                                const card = [...details].find(
                                  ([, shown]) => shown.toLowerCase() === open,
                                )?.[0];
                                go({ ...search, open: undefined }, false);
                                // A person whose card is not drawn leaves focus on the heading.
                                focusSoon(
                                  ...(card === undefined
                                    ? []
                                    : [cardLinkId(card)]),
                                  pageHeadingId,
                                );
                              }}
                            />
                          ),
                        },
                      ]
                    : []),
                  ...(note === undefined ? [] : [note]),
                  ...(discussed === undefined ? [] : [discussed]),
                  ...(featureView && (creating || openedTeam !== undefined)
                    ? [
                        {
                          key: "feature-team",
                          id: featureTeamPanelId,
                          name: "feature team",
                          node: (
                            <FeatureTeamPanel
                              key={openedTeam?.id ?? "new"}
                              team={creating ? undefined : openedTeam}
                              day={day}
                              people={query.data.people}
                              removing={hiresRemoved(query.data)}
                              edits={
                                readOnly
                                  ? noFeatureTeamEdits
                                  : dated
                                    ? undatedChangesLeftOut(featureTeamEdits)
                                    : featureTeamEdits
                              }
                              show={show}
                              narrow={narrow}
                              actions={teamActions}
                              onClose={(from = nowhere) => {
                                openTeam(undefined, () => {
                                  focusFoundSoon(from, () =>
                                    document.getElementById(featureTeamsMenuId),
                                  );
                                });
                              }}
                            />
                          ),
                        },
                      ]
                    : []),
                ])}
              >
                <ReactFlowProvider
                  key={`${featureView ? "feature-teams" : "reporting"} ${lead?.id ?? ""}`}
                >
                  <Chart
                    tree={tree}
                    everyone={everyone}
                    details={details}
                    colours={colours}
                    alone={lead !== undefined}
                    editsTeams={editsTeams}
                    show={show}
                    fixedDay={fixedDay}
                    search={search}
                    onSearch={go}
                    onFeatureTeam={openTeam}
                    controlsPlace={controlsPlace}
                    views={
                      <ViewsMenu
                        saved={views.saved}
                        columns={[]}
                        view={view}
                        onView={onView}
                        onClear={() => {
                          onView(emptyView, false, true);
                        }}
                        pageParts={chartParts(everyone)}
                        choices={departedChoices}
                      />
                    }
                    {...(featureView
                      ? {
                          teamsList: (
                            <FeatureTeamsList
                              teams={(teamsQuery.data as FeatureTeams).teams}
                              show={show}
                              day={drawnOn}
                              canAdd={featureTeamEdits.leads && show !== "live"}
                              onOpen={openTeam}
                              onNew={() => {
                                go(
                                  { ...search, featureTeam: undefined },
                                  false,
                                  () => {
                                    setCreating(true);
                                  },
                                );
                              }}
                            />
                          ),
                        }
                      : {})}
                  />
                </ReactFlowProvider>
              </WithSidePanel>
            )}
          </Stack>
          {question.dialog}
          {views.dialogs}
        </DraftView>
      </PageChanges>
    </DiscussionProvider>
  );
}
