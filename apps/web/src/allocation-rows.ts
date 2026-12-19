// SPDX-License-Identifier: Apache-2.0

// The allocations grid's rows: a row for each person and planned hire, with the work each is
// allocated to month by month, as approved and as drafts make it.

import {
  type AllocatedFeature,
  type Allocation,
  type AllocationDraft,
  type AllocationMonths,
  type Allocations,
  byName,
  type Meaning,
  type OrgChart,
  type PaletteColour,
  percentageIn,
  type Show,
  type TeamMonths,
  type WorkPlace,
} from "@fathom/shared";
import {
  allocatedToGrouping,
  groupedRows,
  type HeldRow,
  rowsByWork,
} from "./allocation-groups.ts";
import { type DraftLike, overPublished, takenBackIn } from "./draft-marks.ts";
import { lastMaker } from "./drafts.ts";
import { hireRows } from "./planned-hire-months.ts";
import { type DraftedPart, viewedDraft } from "./status-mark.tsx";
import {
  personLiveName,
  nameRenaming,
  noRenames,
  type Renamed,
} from "./capacity-names.ts";
import {
  type GridRow,
  type MonthRow,
  personDraft,
  teamMonthRecords,
} from "./team-months.tsx";

import { sharedBeside } from "./grid-drafts.ts";
import { asPublishedDraft } from "./published-drafts.ts";

// A row's lines before its allocations are read.
export const noLines: ReadonlyMap<string, AllocationLine[]> = new Map();

// A feature or activity as allocation lines name it, counted alike. An activity's tip names its
// project or release, which tells apart activities of one name.
export interface AllocatedWork extends AllocatedFeature {
  tip: string;
  // The filter's choice it is: its own, or, for work the reader can't read, one for all of its kind.
  choice: string;
  activity?: true;
}

// The one choice for every feature, or every activity, the reader can't read, never a record's own
// identifier, so a filter kept in an address or a view means the same whichever such records there
// are.
export const unseenFeatureChoice = "unseen-feature";
export const unseenActivityChoice = "unseen-activity";

// Everything the allocations name: their features, then their activities.
export const allocatedWork = ({
  features,
  activities,
}: Allocations): AllocatedWork[] => [
  ...features.map((feature) => ({
    ...feature,
    tip: feature.name,
    choice: feature.unseen === true ? unseenFeatureChoice : feature.id,
  })),
  ...activities.map(({ owner, ...activity }) => ({
    ...activity,
    tip: owner === undefined ? activity.name : `${activity.name} (${owner})`,
    activity: true as const,
    choice: activity.unseen === true ? unseenActivityChoice : activity.id,
  })),
];

// The work some allocation names, which the People tab offers and groups by; Features lists every
// work the allocations list.
export function namedWork(allocations: Allocations): AllocatedWork[] {
  const named = new Set(
    allocations.allocations.map(
      (allocation) => allocation.featureId ?? allocation.activityId,
    ),
  );
  return allocatedWork(allocations).filter(({ id }) => named.has(id));
}

export interface AllocationLine {
  // What the line names: on a person's row, the feature or activity; on a work's row, the person or
  // planned hire.
  key: string;
  // Its name as the Draft view shows it.
  name: string;
  tip: string;
  rename?: AllocatedFeature["rename"];
  meaning: Meaning | null;
  colour: PaletteColour | null;
  // The percentage shown: as drafted, or, for work a draft takes off, as it was before.
  percentage: number;
  // The percentage as approved; null for work a draft adds, or a private change takes back.
  live: number | null;
  // The hours a whole month of the row's time gives, after focus.
  monthHours: number;
  drafted?: DraftedPart;
  draft?: DraftLike;
  // Set on a line as it is live, where draft changes it as drafted says, so it shows Live's dot.
  shownLive?: boolean;
  // Set on every line of a Live row, which names the feature as it is live, with Live's dot where a
  // draft renames it.
  inLiveRow?: true;
}

// An allocation a row's draft changes, by the name of what its line names as the Draft view shows
// it and its colour, with its draft, as the row's menu says it.
export interface DraftedWork {
  key: string;
  name: string;
  colour: PaletteColour | null;
  // Its months against which the draft is said: as approved, or as the draft a private change takes
  // back has them.
  before: AllocationMonths;
  draft: AllocationDraft;
}

// A row of allocation lines by month, as approved and as drafts make them.
export interface LinedRow extends GridRow {
  // The months this row holds, when a record has a row under each of several groups.
  holds?: ReadonlySet<string>;
  allocated: ReadonlyMap<string, AllocationLine[]>;
  // The allocations the row's draft changes in the months it holds.
  draftedWork?: readonly DraftedWork[];
  live?: this | undefined;
  // The row as everyone else sees it, where the user's private change stands over a published
  // draft: made as that draft makes the months.
  shared?: this | undefined;
  // Set on a drafted row's Live row; a row with no draft is alike either side.
  side?: Side;
}

export interface AllocationRow extends HeldRow, LinedRow {}

// What a line names, from its allocation.
export type LineNaming = (
  allocation: Allocation,
) => Pick<
  AllocationLine,
  "key" | "name" | "tip" | "rename" | "meaning" | "colour" | "monthHours"
>;

// Which of a record's rows: as drafts make it, or as it is live.
export type Side = "drafted" | "live";

export const sideOf = (row: Pick<AllocationRow, "side">): Side =>
  row.side ?? "drafted";

// A line's percentage on the side drawn. Work a draft takes off shows struck through on the drafted
// side, so counts nothing there.
export const percentageOn = (
  {
    percentage,
    live,
    drafted,
  }: Pick<AllocationLine, "percentage" | "live" | "drafted">,
  side: Side,
): number => {
  if (side === "live") return live ?? 0;
  return drafted === "removed" ? 0 : percentage;
};

// The side a record's own row draws: as it is live under Live only, otherwise as drafted, with its
// Live row beside it under Drafts & Live.
export const recordSide = (show: Show): Side =>
  show === "live" ? "live" : "drafted";

// The side the total rows count: drafts only with drafts applied, since a total row has no Live row
// to show the other beside it.
export const totalsSide = (show: Show): Side =>
  show === "drafts" ? "drafted" : "live";

export const holdsMonth = (row: Pick<LinedRow, "holds">, month: string) =>
  row.holds === undefined || row.holds.has(month);

export function allocatableIn(row: AllocationRow, month: string): boolean {
  return holdsMonth(row, month) && !row.outside.has(month);
}

// A month outside a row's time, as it's said: Left, after the last month someone is employed, or
// Ended, after a work's last month; or Not started, before the first, or a planned hire's expected
// month.
export interface OutsideWords {
  words: "Left" | "Ended" | "Not started";
  month: string;
}

// When someone's start or end is still to come: the month they start, or a planned hire is
// expected, and the last month they're employed.
export interface EmploymentAhead {
  starts?: string;
  lastMonth?: string;
}

type Employment = Pick<AllocationRow, "outside" | "expected">;

const employedIn = (row: Employment, months: readonly string[]) =>
  months.filter((month) => !row.outside.has(month));

// What a month outside someone's employment says; none for a month in their employment, or one with
// neither a month employed nor an expected month to name in the months given.
export function outsideWords(
  row: Employment,
  months: readonly string[],
  month: string,
): OutsideWords | undefined {
  if (!row.outside.has(month)) return undefined;
  const employed = employedIn(row, months);
  const before = employed.filter((one) => one < month).at(-1);
  if (before !== undefined) return { words: "Left", month: before };
  const after = employed.find((one) => one > month) ?? row.expected;
  return after === undefined
    ? undefined
    : { words: "Not started", month: after };
}

// Whether a row holds work allocated in a month outside its person's employment, which its lines
// warn of and the Warnings choice keeps.
export const warned = (row: AllocationRow): boolean =>
  [...row.allocated].some(
    ([month, lines]) => lines.length > 0 && row.outside.has(month),
  );

// When someone's start or end is still to come, from the current month, in the months given.
export function employmentAhead(
  row: Employment,
  months: readonly string[],
  current: string,
): EmploymentAhead {
  const employed = employedIn(row, months);
  const first = employed[0] ?? row.expected;
  const last = employed.at(-1);
  const leaves =
    last !== undefined &&
    months.some((month) => month > last && row.outside.has(month));
  return {
    ...(first !== undefined && first > current ? { starts: first } : {}),
    ...(leaves && last >= current ? { lastMonth: last } : {}),
  };
}

// The month New allocation starts from: the current month, or the row's first month from then in
// its person's employment, such as a planned hire's expected month, among the months given; a row
// under a group holding only some of their months starts from the current month all the same.
export const firstAllocatable = (
  row: AllocationRow,
  months: readonly string[],
  current: string,
): string =>
  months.find((month) => month >= current && !row.outside.has(month)) ??
  current;

// A person's line names an allocation's work, with the hours a whole month of its person's time
// gives.
const workOf =
  (works: ReadonlyMap<string, AllocatedWork>): LineNaming =>
  (allocation) => {
    // Every allocation names a feature or an activity, which the server lists.
    const key = String(allocation.featureId ?? allocation.activityId);
    const { name, tip, rename, meaning, colour } = works.get(
      key,
    ) as AllocatedWork;
    return {
      key,
      name,
      tip,
      ...(rename === undefined ? {} : { rename }),
      meaning,
      colour,
      monthHours: hoursOf(allocation),
    };
  };

const liveNameOf = (work: Pick<AllocatedFeature, "name" | "rename">) =>
  typeof work.rename?.live.name === "string"
    ? work.rename.live.name
    : work.name;

const unplaced = <Work extends WorkPlace>(work: Work): Work => {
  const kept = { ...work };
  delete kept.teamId;
  delete kept.projectIds;
  delete kept.target;
  delete kept.releaseId;
  return kept;
};

// The features, activities and projects as the Draft view names and places them: as a draft makes
// one where the view shows the draft, otherwise as it is live.
export function namedIn(allocations: Allocations, show: Show): Allocations {
  const named = <Work extends AllocatedFeature>({
    places,
    ...work
  }: Work): Work => {
    const placed =
      places === undefined || show === "both"
        ? work
        : {
            ...unplaced(work),
            ...(show === "live" ? places.live : places.applied),
          };
    return (
      viewedDraft(work.rename, show).draft === undefined
        ? { ...placed, name: liveNameOf(work) }
        : placed
    ) as Work;
  };
  return {
    ...allocations,
    ...(allocations.projects === undefined
      ? {}
      : {
          projects: allocations.projects.map(({ names, ...project }) =>
            names === undefined || show === "both"
              ? project
              : {
                  ...project,
                  ...(show === "live" ? names.live : names.applied),
                },
          ),
        }),
    features: allocations.features.map(named),
    activities: allocations.activities.map((activity) => {
      const { owners, ...work } = named(activity);
      if (owners === undefined || show === "both") return work;
      return { ...work, owner: show === "live" ? owners.live : owners.applied };
    }),
  };
}

// The hours a whole month of an allocation's person's time gives, none for a reader not sent them.
export const hoursOf = (allocation: Allocation): number =>
  allocation.hours ?? 0;

// A month's allocations as approved, each feature or activity by name.
function liveLines(
  allocations: readonly Allocation[],
  lineOf: LineNaming,
  month: string,
): AllocationLine[] {
  return allocations.flatMap((allocation): AllocationLine[] => {
    const percentage = percentageIn(allocation.months, month);
    return percentage === null
      ? []
      : [{ ...lineOf(allocation), percentage, live: percentage }];
  });
}

type Drafted = Allocation & { draft: AllocationDraft };

const isDrafted = (allocation: Allocation): allocation is Drafted =>
  allocation.draft !== undefined;

const draftedPercentage = ({ draft }: Drafted, month: string) =>
  draft.action === "deleted" ? null : percentageIn(draft.months, month);

// The allocation as everyone else sees it: the user's private change put back as the published
// draft it stands over, or as it is where it stands over none.
export function asEveryoneSees(drafted: Allocation): Allocation {
  if (drafted.draft?.unpublished !== true) return drafted;
  const { draft, ...allocation } = drafted;
  const { shared } = draft;
  return shared === undefined
    ? allocation
    : {
        ...allocation,
        draft: {
          ...asPublishedDraft(draft, shared),
          months: shared.fields.months,
        },
      };
}

// An allocation's percentage in a month as its draft makes it, none where a draft removes it.
export const madePercentage = (allocation: Allocation, month: string) =>
  isDrafted(allocation)
    ? draftedPercentage(allocation, month)
    : percentageIn(allocation.months, month);

// The months an allocation's draft is told against: as they are live, or, for a private change taking
// a published draft back, as that draft leaves them, since the change is from those.
export const monthsBefore = ({
  months,
  draft,
}: Pick<Allocation, "months" | "draft">): AllocationMonths => {
  if (draft?.takesBack !== true || draft.shared === undefined) return months;
  return draft.shared.action === "deleted" ? {} : draft.shared.fields.months;
};

// Whether a draft changes a month: from the months it is told against, or, for a private change over
// a published draft, from that draft, though it puts the month back as it is live.
function changesMonth(allocation: Allocation, month: string): boolean {
  const made = madePercentage(allocation, month);
  if (made !== percentageIn(monthsBefore(allocation), month)) return true;
  const published = publishedIn(allocation, month);
  return published !== undefined && published !== made;
}

// A month's percentage as the published draft a private change stands over makes it; undefined
// where the allocation holds no private change over a published draft.
function publishedIn(
  allocation: Allocation,
  month: string,
): number | null | undefined {
  const published = asEveryoneSees(allocation);
  return published !== allocation && isDrafted(published)
    ? draftedPercentage(published, month)
    : undefined;
}

// The draft a month's line is marked with: the published draft a private change stands over, in a
// month the change leaves as that draft has it, else the allocation's own.
function lineDraft(allocation: Drafted, month: string): AllocationDraft {
  const published = asEveryoneSees(allocation);
  return isDrafted(published) &&
    publishedIn(allocation, month) === draftedPercentage(allocation, month)
    ? published.draft
    : allocation.draft;
}

// A month's allocations as drafts make them, with the features they add, take off, or change
// marked. With drafts applied, work a draft takes off is gone, rather than struck through.
function draftedLines(
  allocations: readonly Drafted[],
  lineOf: LineNaming,
  month: string,
  show: Show,
): AllocationLine[] {
  return allocations.flatMap((allocation): AllocationLine[] => {
    const live = percentageIn(allocation.months, month);
    const draft = lineDraft(allocation, month);
    const drafted = draftedPercentage(allocation, month);
    const work = lineOf(allocation);
    if (drafted === null) {
      // What the line had before: live, else as the draft is told against, else as the published
      // draft a private change empties makes it.
      const removed =
        live ??
        percentageIn(monthsBefore(allocation), month) ??
        publishedIn(allocation, month) ??
        null;
      return removed === null || show === "drafts"
        ? []
        : [{ ...work, percentage: removed, live, drafted: "removed", draft }];
    }
    if (!changesMonth(allocation, month)) {
      return [{ ...work, percentage: drafted, live }];
    }
    return [
      {
        ...work,
        percentage: drafted,
        live,
        drafted: live === null ? "added" : "changed",
        draft,
      },
    ];
  });
}

const keysOf = (lines: readonly AllocationLine[]) =>
  lines.filter(({ drafted }) => drafted !== "removed").map(({ key }) => key);

// Each month's lines by name, leaving out the months with none.
const linesByMonth = (
  months: readonly string[],
  linesIn: (month: string) => AllocationLine[],
): Map<string, AllocationLine[]> =>
  new Map(
    months.flatMap((month): [string, AllocationLine[]][] => {
      const lines = linesIn(month).sort(byName);
      return lines.length === 0 ? [] : [[month, lines]];
    }),
  );

// A row with its allocations, and, when drafts change any of its months shown, the row as drafted
// with the row as approved kept for the Live row. Rejected drafts are with their makers, so drafts
// applied leaves them out.
export function withAllocations<Row extends LinedRow>(
  base: Row,
  allocations: readonly Allocation[],
  lineOf: LineNaming,
  allMonths: readonly string[],
  show: Show,
): Row {
  const months = allMonths.filter((month) => holdsMonth(base, month));
  const liveIn = linesByMonth(months, (month) =>
    liveLines(allocations, lineOf, month),
  );
  const live: Row = {
    ...base,
    values: Object.fromEntries(
      [...liveIn].map(([month, lines]) => [month, keysOf(lines)]),
    ),
    allocated: liveIn,
  };
  const withDraftShown = allocations
    .filter(isDrafted)
    .filter(({ draft }) => !takenBackIn(draft, show));
  const withoutDraftShown = allocations.filter(
    (allocation) => !withDraftShown.some(({ id }) => id === allocation.id),
  );
  const changed = months.filter((month) =>
    withDraftShown.some((allocation) => changesMonth(allocation, month)),
  );
  // The row as everyone else sees it, where it holds the user's private change over a published
  // draft, made by this same code.
  const seenBoth = allocations.map(
    (allocation) => [allocation, asEveryoneSees(allocation)] as const,
  );
  const everyoneSees = seenBoth.map(([, seen]) => seen);
  const shared = allocations.some(({ draft }) => overPublished(draft))
    ? withAllocations(base, everyoneSees, lineOf, allMonths, show)
    : undefined;
  if (changed.length === 0 && shared?.draft === undefined) return live;
  // A private row that changes nothing here would only repeat the published draft's.
  if (
    shared?.draft !== undefined &&
    months.every((month) =>
      seenBoth.every(
        ([own, seen]) =>
          madePercentage(own, month) === madePercentage(seen, month),
      ),
    )
  )
    return shared;
  const changing = withDraftShown.filter((allocation) =>
    changed.some((month) => changesMonth(allocation, month)),
  );
  const draftedWork = changing.map((allocation): DraftedWork => {
    const { key, name, colour } = lineOf(allocation);
    return {
      key,
      name,
      colour,
      before: monthsBefore(allocation),
      draft: allocation.draft,
    };
  });
  const rejected = draftedWork.filter(
    ({ draft }) => draft.state === "rejected" && draft.reason !== undefined,
  );
  const drafts = withDraftShown.map(({ draft }) => draft);
  const draftedIn = linesByMonth(months, (month) => [
    ...draftedLines(withDraftShown, lineOf, month, show),
    ...liveLines(withoutDraftShown, lineOf, month),
  ]);
  return {
    ...live,
    values: Object.fromEntries(
      [...draftedIn].map(([month, lines]) => [month, keysOf(lines)]),
    ),
    allocated: draftedIn,
    draft: {
      action: "changed",
      changed,
      live: { values: live.values, links: {} },
      ...personDraft(drafts),
      ...lastMaker(drafts),
      // Who last changed each allocation's draft, by its work, as the row's menu names them.
      changedBy: Object.fromEntries(
        draftedWork.map(({ key, draft }) => [
          key,
          draft.changedBy?.months ?? draft.madeBy,
        ]),
      ),
      // Why each rejected draft was, naming its work where several are.
      ...(rejected.length === 0
        ? {}
        : {
            reason:
              rejected.length === 1
                ? rejected[0]?.draft.reason
                : rejected
                    .map(
                      ({ name, draft }) => `${name}: ${String(draft.reason)}`,
                    )
                    .join("; "),
          }),
      ...sharedBeside(shared?.draft, { values: shared?.values, links: {} }),
    },
    draftedWork,
    live: withLiveMarks(live, draftedIn),
    ...(shared?.draft === undefined ? {} : { shared }),
  };
}

// The row as approved, for its Live row, with each line a draft takes off or changes marked as
// live.
function withLiveMarks<Row extends LinedRow>(
  live: Row,
  draftedIn: ReadonlyMap<string, AllocationLine[]>,
): Row {
  return {
    ...live,
    side: "live",
    allocated: new Map(
      [...live.allocated].map(([month, lines]): [string, AllocationLine[]] => {
        const changed = new Map(
          (draftedIn.get(month) ?? []).flatMap(({ key, drafted, draft }) =>
            (drafted === "removed" || drafted === "changed") &&
            draft !== undefined
              ? [[key, { drafted, draft }] as const]
              : [],
          ),
        );
        return [
          month,
          lines.map((line) => {
            const change = changed.get(line.key);
            const asLive = {
              ...line,
              name: liveNameOf(line),
              inLiveRow: true as const,
            };
            return change === undefined
              ? asLive
              : { ...asLive, ...change, shownLive: true };
          }),
        ];
      }),
    ),
  };
}

type BaseRow = MonthRow & Pick<AllocationRow, "holds" | "allocated">;

// Allocations by whom they name: a person, or a planned hire.
function byAssignee(allocations: readonly Allocation[]) {
  const ofPeople = new Map<string, Allocation[]>();
  const ofHires = new Map<string, Allocation[]>();
  for (const allocation of allocations) {
    const [map, id] =
      allocation.personId === null
        ? [ofHires, allocation.plannedHireId]
        : [ofPeople, allocation.personId];
    // Every allocation names a person or a planned hire.
    const key = id as string;
    map.set(key, [...(map.get(key) ?? []), allocation]);
  }
  return { ofPeople, ofHires };
}

const renamedOf = (renamed: Renamed | undefined): Pick<GridRow, "renamed"> =>
  renamed === undefined ? {} : { renamed: nameRenaming(renamed) };

// A row whose Live row, under it, names its person as they are live.
function withLiveName<Row extends LinedRow>(
  row: Row,
  renamed: Renamed | undefined,
): Row {
  const { live } = row;
  if (live === undefined || renamed === undefined) return row;
  return {
    ...row,
    live: { ...live, name: personLiveName(renamed) },
  };
}

// A row for each person, as the Teams grid has them, and each planned hire, with their allocations
// as the Draft menu shows them, and each person's name marked where a draft renames them.
export function allocationMonthRecords({
  teamMonths,
  allocations,
  chart,
  renames = noRenames,
  grouping,
  show,
}: {
  teamMonths: TeamMonths;
  allocations: Allocations;
  chart: OrgChart;
  renames?: ReadonlyMap<string, Renamed>;
  grouping: string | undefined;
  show: Show;
}): AllocationRow[] {
  const works = new Map(
    allocatedWork(allocations).map((work) => [work.id, work]),
  );
  const { ofPeople, ofHires } = byAssignee(allocations.allocations);
  const managersOf = new Map(
    teamMonths.people.map(({ id, managers }) => [id, managers]),
  );
  const everyone = teamMonthRecords(
    teamMonths,
    hireRows(chart, teamMonths.months),
  ).flatMap((person) =>
    groupedRows<BaseRow>(
      {
        id: person.id,
        personId: person.personId,
        name: person.name,
        manager: person.manager,
        values: {},
        links: {},
        allocated: noLines,
        outside: person.outside,
        ...renamedOf(renames.get(person.personId)),
        ...(person.madeName === undefined ? {} : { madeName: person.madeName }),
        ...(person.plannedHire === undefined ? {} : { plannedHire: true }),
        ...(person.expected === undefined ? {} : { expected: person.expected }),
      },
      {
        teamsIn: person.teamsIn,
        managers: managersOf.get(person.personId),
        months: teamMonths.months,
        grouping,
      },
    ),
  );
  const rows = (base: BaseRow, of: ReadonlyMap<string, Allocation[]>) => {
    const theirs = of.get(base.personId) ?? [];
    return (
      grouping === allocatedToGrouping
        ? rowsByWork(base, theirs)
        : [{ row: base, allocations: theirs }]
    ).map(({ row, allocations: own }) =>
      withLiveName(
        withAllocations<AllocationRow>(
          row,
          own,
          workOf(works),
          teamMonths.months,
          show,
        ),
        renames.get(row.personId),
      ),
    );
  };
  return everyone.flatMap((row) =>
    rows(row, row.plannedHire === true ? ofHires : ofPeople),
  );
}
