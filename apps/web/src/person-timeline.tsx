// SPDX-License-Identifier: Apache-2.0

// A person's timeline beside People: its read, its changes in words, the preview ending their
// details, and its panel.

import {
  builtInColumnNames,
  type HeldColumnValues,
  nextChangeDay,
  type Person,
  type Show,
  type TimelineChange,
  type TimelineDay,
  type TimelineField,
  type TimelineRecord,
  timelineSchema,
} from "@fathom/shared";
import { Anchor } from "@mantine/core";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { getJson } from "./api.ts";
import { valueText } from "./changes.ts";
import type { HeldWords } from "./coming-values.tsx";
import { emptiedWords, noneInSentence } from "./draft-marks.ts";
import { foldControl } from "./folded-note.tsx";
import { focusSoon } from "./focus.ts";
import { LoadProblem } from "./load-problem.tsx";
import { peopleQuery } from "./people.ts";
import { isHire } from "./people-rows.ts";
import type { Phrase } from "./phrase.tsx";
import classes from "./record-details.module.css";
import { RecordSection } from "./record-details.tsx";
import {
  type DayLink,
  RecordTimeline,
  TimelineDayRow,
  type TimelineChangeShown,
  type TimelineDayShown,
} from "./record-timeline.tsx";
import { type SidePanel, SidePanelFrame } from "./side-panel.tsx";
import { partShownIn, useDraftView } from "./status-mark.tsx";
import { today } from "./today.ts";

// Under the people's key, so whatever reloads the people reloads it.
export const personTimelineQuery = (personId: string) =>
  queryOptions({
    queryKey: [...peopleQuery.queryKey, personId, "timeline"],
    queryFn: () =>
      getJson(
        `/api/people/${encodeURIComponent(personId)}/timeline`,
        timelineSchema,
      ),
  });

// Every field named, the kind of record each one's values are, which the compiler checks, and,
// where its name reads badly with No before it, what none is called.
const fields: Record<
  TimelineField,
  { name: string; links?: RecordLink; none?: string }
> = {
  filled: { name: "Filled", links: "hire" },
  start: { name: "Start" },
  position: { name: builtInColumnNames.get("positionId") as string },
  manager: {
    name: builtInColumnNames.get("managerId") as string,
    links: "person",
    none: "No manager",
  },
  hasReports: { name: builtInColumnNames.get("isManager") as string },
  // Named by the column it is about.
  column: { name: "" },
  featureTeams: { name: "Feature teams", links: "team" },
  leads: { name: "Leads", links: "team" },
  reports: { name: "Direct reports", links: "person" },
  members: { name: "Members", links: "person" },
  end: { name: "End" },
};

type RecordLink = "person" | "team" | "hire";

// How a change's records link: a person to their details, a team to the org chart, a planned hire
// by its key; and an added column's value in words, null for an empty one, and none for one that
// can't be read.
export interface TimelineLinks {
  person: (record: TimelineRecord) => (() => void) | undefined;
  team: (record: TimelineRecord) => (() => void) | undefined;
  hire: (record: TimelineRecord) => (() => void) | undefined;
  column?: HeldWords;
}

type Shown = TimelineRecord | boolean | string | null;

// A change's value and what it was, an added column's in words, so each reads as a field's does;
// none where the column's values can't be read, which names the column alone.
function valuesOf(
  change: TimelineChange,
  links: TimelineLinks,
): { value?: Shown | undefined; was?: Shown | undefined } {
  if (change.field !== "column") return change;
  const { column, columnValue, columnWas } = change;
  const { column: words } = links;
  if (column === undefined || words === undefined) return {};
  const shown = (held: HeldColumnValues | null | undefined) =>
    held == null ? held : words(column.id, held);
  const value = shown(columnValue);
  const was = shown(columnWas);
  // A value that can't be read leaves the column named alone, rather than saying it was emptied.
  if (
    (columnValue !== undefined && value === undefined) ||
    (columnWas !== undefined && was === undefined)
  ) {
    return {};
  }
  return { value, was };
}

const linkOf = (kind: RecordLink, links: TimelineLinks) => {
  switch (kind) {
    case "person":
      return links.person;
    case "team":
      return links.team;
    case "hire":
      return links.hire;
  }
};

// A record's link, where it has one.
const shownBy = (onShow: (() => void) | undefined) =>
  onShow === undefined ? {} : { onShow };

// A change in words: the field, the new value, then what it changed from; a first value alone; a
// list's part added or removed, with the team a member joined or left; Start and End alone.
export function timelineWords(
  change: TimelineChange,
  links: TimelineLinks,
): Phrase {
  const { links: kind, none, ...field } = fields[change.field];
  const { column } = change;
  const name =
    column === undefined
      ? field.name
      : (links.column?.columnName?.(column.id) ?? column.name);
  const { value: changed, was } = valuesOf(change, links);
  const value = (held: TimelineRecord | boolean | string) => {
    if (typeof held === "string") return { value: held };
    if (typeof held === "boolean") {
      return { value: String(valueText(change.field, held)) };
    }
    const onShow = kind === undefined ? undefined : linkOf(kind, links)(held);
    const shown = change.field === "filled" ? `#${held.name}` : held.name;
    return onShow === undefined ? { value: shown } : { value: shown, onShow };
  };
  if (changed === undefined) return [{ strong: name }];
  const words: Phrase[number][] = [
    { strong: name },
    " ",
    changed === null ? { value: emptiedWords(name, none) } : value(changed),
  ];
  if (change.part !== undefined) words.push(` ${change.part}`);
  if (change.team !== undefined) {
    words.push(change.part === "removed" ? " from " : " to ", {
      value: change.team.name,
      ...shownBy(links.team(change.team)),
    });
  }
  if (was !== undefined) {
    words.push(
      ...(was === null
        ? [` changed from ${noneInSentence(name, none)}`]
        : [" changed from ", value(was)]),
    );
  }
  if (change.others !== undefined) {
    words.push(
      `, with ${String(change.others)} ${change.others === 1 ? "other" : "others"}`,
    );
  }
  return words;
}

// A change's draft as the marks take it: adding the change to the timeline, or taking it away.
const draftOf = ({
  state,
  unpublished,
  removed,
}: NonNullable<TimelineChange["draft"]>): NonNullable<
  TimelineChangeShown["draft"]
> => ({
  draft: { action: "changed", state, unpublished },
  part: removed === true ? "removed" : "added",
});

// The days of changes a Draft view shows, in words, leaving out a day with none.
export const inWords = (
  days: readonly TimelineDay[],
  links: TimelineLinks,
  show: Show,
): TimelineDayShown[] =>
  days.flatMap(({ day, changes }) => {
    const shown = changes.flatMap((change) => {
      const draft =
        change.draft === undefined ? undefined : draftOf(change.draft);
      const part = draft?.part;
      return partShownIn(
        { part, live: part !== "added", draft: draft?.draft },
        show,
      )
        ? [{ phrase: timelineWords(change, links), draft }]
        : [];
    });
    return shown.length === 0 ? [] : [{ day, changes: shown }];
  });

const panelTitleId = "person-timeline-title";
export const timelinePanelId = "person-timeline-panel";
const showButtonId = "person-timeline-show";

// What a person's details and the timeline's panel need of the page.
interface TimelineContext {
  personId: string;
  shownOn: string | undefined;
  links: TimelineLinks;
  dayLink: DayLink | undefined;
}

// Opens the person's timeline, where focus goes back once it closes.
function ShowTimeline({ onOpen }: { onOpen: () => void }) {
  return (
    <Anchor
      id={showButtonId}
      component="button"
      type="button"
      className={foldControl}
      onClick={onOpen}
    >
      Show timeline
    </Anchor>
  );
}

// The end of a person's details: the next day of changes after the day shown and the latest on or
// before it, then Show timeline.
export function TimelinePreview({
  personId,
  shownOn,
  links,
  dayLink,
  onOpen,
}: TimelineContext & { onOpen: () => void }) {
  const query = useQuery(personTimelineQuery(personId));
  const now = today();
  const show = useDraftView();
  const shown = shownOn ?? now;
  const days = inWords(query.data?.days ?? [], links, show);
  const next = nextChangeDay(days, shown);
  const last = days.findLast(({ day }) => day <= shown);
  return (
    <RecordSection
      id="person-timeline"
      title="Timeline"
      body={
        query.isError ? (
          <LoadProblem
            what="the timeline"
            onRetry={() => {
              void query.refetch();
            }}
          />
        ) : (
          <>
            <dl className={classes.list}>
              {[next, last].flatMap((day) =>
                day === undefined
                  ? []
                  : [
                      <TimelineDayRow
                        key={day.day}
                        day={day}
                        today={now}
                        marked={false}
                        dayLink={dayLink}
                      />,
                    ],
              )}
            </dl>
            <ShowTimeline onOpen={onOpen} />
          </>
        )
      }
    />
  );
}

function PersonTimelinePanel({
  personId,
  name,
  shownOn,
  links,
  dayLink,
  narrow,
  onClose,
}: TimelineContext & { name: string; narrow: boolean; onClose: () => void }) {
  const query = useQuery(personTimelineQuery(personId));
  const show = useDraftView();
  const now = today();
  return (
    <SidePanelFrame
      id={timelinePanelId}
      titleId={panelTitleId}
      title="Timeline"
      subtitle={name}
      narrow={narrow}
      close={{ label: "Close timeline", onClose }}
    >
      {query.isError ? (
        <LoadProblem
          what="the timeline"
          onRetry={() => {
            void query.refetch();
          }}
        />
      ) : (
        <RecordTimeline
          days={inWords(query.data?.days ?? [], links, show)}
          today={now}
          shown={shownOn ?? now}
          dayLink={dayLink}
        />
      )}
    </SidePanelFrame>
  );
}

// Moving People to a day, where the reader may show it.
const dayLinkOf = (
  dates:
    | { laterDays: boolean; onDay: (day: string | undefined) => void }
    | undefined,
  leave: (go: () => void) => void,
): DayLink | undefined =>
  dates === undefined
    ? undefined
    : (day) =>
        day > today() && !dates.laterDays
          ? undefined
          : () => {
              leave(() => {
                dates.onDay(day === today() ? undefined : day);
              });
            };

// A person's timeline on People: what its records open, which days move the page, the stack with
// its panel when it is open, and what the person's details need to show its preview. None for a
// planned hire, or a role that doesn't see start and end dates.
export function usePersonTimeline({
  people,
  shown,
  shownOn,
  opened,
  onShow,
  showDates,
  seesFeatureTeams,
  dates,
  leave,
  showRecord,
  open,
  narrow,
  columnWords,
}: {
  people: readonly Person[] | undefined;
  shown: Person | undefined;
  shownOn: string | undefined;
  opened: boolean;
  onShow: (opened: boolean) => void;
  showDates: boolean;
  seesFeatureTeams: boolean;
  // Moving People to another day, and whether it shows later days too, for a role that sees others.
  dates:
    | { laterDays: boolean; onDay: (day: string | undefined) => void }
    | undefined;
  leave: (go: () => void) => void;
  showRecord: (employeeId: string) => void;
  open: string | undefined;
  narrow: boolean;
  columnWords: HeldWords;
}): {
  stacked: (panels: SidePanel[]) => SidePanel[];
  // Moving People to a day, whether or not anyone's details are shown.
  dayLink: DayLink | undefined;
  details:
    | (Omit<TimelineContext, "personId" | "shownOn"> & { onOpen: () => void })
    | undefined;
} {
  const navigate = useNavigate();
  const dayLink = dayLinkOf(dates, leave);
  if (!showDates || shown === undefined || isHire(shown)) {
    return { stacked: (panels) => panels, dayLink, details: undefined };
  }
  const links: TimelineLinks = {
    person: ({ id }) => {
      const employeeId = people?.find((one) => one.id === id)?.employeeId;
      return employeeId === undefined
        ? undefined
        : () => {
            showRecord(employeeId);
          };
    },
    team: ({ id }) =>
      seesFeatureTeams
        ? () => {
            leave(() => {
              void navigate({
                to: "/org-chart",
                search: { view: "feature-teams", featureTeam: id, open },
              });
            });
          }
        : undefined,
    hire: ({ keyNumber }) =>
      keyNumber === undefined
        ? undefined
        : () => {
            leave(() => {
              void navigate({
                to: "/go/$kind/$keyNumber",
                params: { kind: "hire", keyNumber: String(keyNumber) },
              });
            });
          },
    column: columnWords,
  };
  const panel: SidePanel | undefined = opened
    ? {
        key: "person-timeline",
        id: timelinePanelId,
        name: "timeline",
        node: (
          <PersonTimelinePanel
            personId={shown.id}
            name={shown.preferredName}
            shownOn={shownOn}
            links={links}
            dayLink={dayLink}
            narrow={narrow}
            onClose={() => {
              onShow(false);
              focusSoon(showButtonId);
            }}
          />
        ),
      }
    : undefined;
  return {
    // The panels given are the details the timeline opens from. A narrow screen shows the panel
    // opened last, or the top one of those opened together, as from an address naming both, so
    // there it goes above.
    dayLink,
    stacked: (panels) => {
      if (panel === undefined) return panels;
      return narrow ? [panel, ...panels] : [...panels, panel];
    },
    details: {
      links,
      dayLink,
      onOpen: () => {
        onShow(true);
        focusSoon(panelTitleId);
      },
    },
  };
}
