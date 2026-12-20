// SPDX-License-Identifier: Apache-2.0

// What the Releases page's tabs share apart from drawing: each row's Schedule column and the rows
// grouped by it, the features targeting a row's cycles and its Features column, a record's rows for
// its details, and a row's menu discarding or resubmitting the draft it shows.

import {
  type Feature,
  featureReleaseColumnKey,
  type RecordRef,
  type ReleaseStream,
  type Show,
  withoutRemovals,
  releaseColumnNames,
} from "@fathom/shared";
import { noDrafts } from "./drafts.ts";
import { recordIn } from "./live-records.ts";
import { derivedColumn } from "./grid-drafts.ts";
import type { ReactNode } from "react";
import { type AddedColumns, addedColumnsOf } from "./added-columns.ts";
import { byChoice, holdsChoices } from "./choice-grouping.ts";
import type { LayerRecord } from "./release-layer.tsx";
import { columnOf } from "./feature-board.ts";
import { livePlanRecords, recordsColumn } from "./plan-table.tsx";
import { choice } from "./lists.ts";
import { fieldColumn } from "./grid-columns.tsx";
import type {
  CellRecord,
  Column,
  GridRecord,
  RowGrouping,
} from "./record-table.ts";
import { resubmitRecordDraft, type SavedStream } from "./releases.ts";

// Each row's schedule, a choice of every schedule, by its ID in the row's schedule field, which
// every row has, read only, as on the Releases and Cycles tabs.
export const scheduleColumn = <
  Rec extends GridRecord & {
    schedule: string;
    draft?: { live: object } | undefined;
  },
>(
  streams: readonly ReleaseStream[],
): Column<Rec, never> =>
  fieldColumn<Rec, never>("schedule", "choice", {
    label: releaseColumnNames.schedule,
    required: true,
    multiple: false,
    choices: streams.map(({ id, name }) => choice(id, name, false)),
    readOnly: true,
  });

// The rows grouped by their schedule.
export const bySchedule = <
  Rec extends GridRecord & {
    schedule: string;
    draft?: { live: object } | undefined;
  },
>(
  streams: readonly ReleaseStream[],
): RowGrouping<Rec>[] => [byChoice(scheduleColumn<Rec>(streams))];

// The columns added to a tab's table, changed only in a record's details.
export const readOnlyAdded = <Rec extends CellRecord>(
  added: AddedColumns,
): Column<Rec, never>[] =>
  addedColumnsOf<Rec, never>(added).map((column) => ({
    ...column,
    readOnly: true,
  }));

// The rows grouped by each added column that holds choices.
export const addedGroupings = <Rec extends CellRecord>(
  added: AddedColumns,
): RowGrouping<Rec>[] =>
  readOnlyAdded<Rec>(added)
    .filter(holdsChoices)
    .map((column) => byChoice(column));

// The plan's features as the tabs show them: every one, and those targeting any of the cycles
// given, by their choices, as drafts make them, leaving out those drafted to be removed, or as they
// are live, in the plan's order. Those who see only planning configuration see no features, so the
// tabs leave their Features columns out.
export interface PlannedFeatures {
  all: readonly Feature[];
  in: (cycles: readonly string[], live: boolean) => Feature[];
}

export function plannedFeatures(features: readonly Feature[]): PlannedFeatures {
  const drafted = withoutRemovals(features);
  const live = livePlanRecords(features);
  return {
    all: features,
    in: (cycles, isLive) => {
      const targeted = new Set(cycles);
      return (isLive ? live : drafted).filter((feature) =>
        targeted.has(columnOf(feature)),
      );
    },
  };
}

// Where the page sends someone to see features: one feature's details on Features, or those of a
// release or a cycle, by Features' filter of them, as a table, or on the Board from the cycle they
// start in.
export type FeaturesAt =
  | { feature: string }
  | {
      filter: {
        key: typeof featureReleaseColumnKey | "targetCycle";
        value: string;
      };
      board?: { stream: string; from: string } | undefined;
    };

export const featuresColumnKey = "features";

// Opens a record's details on its own tab of the Releases page, as a link in another's details does.
export type ShowIn = (
  tab: "releases" | "cycles" | "schedules",
  record: string,
) => void;

// The tab each kind of record a timeline mark stands for is on.
const tabOf = {
  release: "releases",
  cycle: "cycles",
  schedule: "schedules",
} as const;

// Opens a timeline mark's record: on this tab where it is of the tab's own kind, and on its own tab
// otherwise.
export const markOpener =
  (own: LayerRecord["kind"], openOwn: (id: string) => void, showIn: ShowIn) =>
  ({ kind, id }: LayerRecord) => {
    if (kind === own) openOwn(id);
    // The kind is always one of the fixed kinds.
    // eslint-disable-next-line security/detect-object-injection
    else showIn(tabOf[kind], id);
  };

// Shows a schedule's releases or cycles on their tab, filtered to it.
export type ShowScheduleIn = (
  tab: "releases" | "cycles",
  schedule: string,
) => void;

// A record's details' columns, each named here drawing its value as given, such as a link.
export const drawnAs = <Rec extends GridRecord>(
  columns: readonly Column<Rec, never>[],
  drawn: Partial<Record<keyof Rec & string, (row: Rec) => ReactNode>>,
): Column<Rec, never>[] =>
  columns.map((column) => {
    const draw = new Map<string, ((row: Rec) => ReactNode) | undefined>(
      Object.entries(drawn),
    ).get(column.key);
    return draw === undefined ? column : { ...column, content: draw };
  });

// A row's features, named in one line as any table names several records, worked out from the
// cycles they target, so read only: as drafts make them, or, in a row as it is live and under a
// drafted row, as they are live. A draft moving the row's cycles changes them, as its field named
// by changesWith says, unless they name the same features both ways, as when a release has none.
export const featuresColumn = <
  Values extends object,
  Rec extends GridRecord &
    Values & { live: boolean; draft?: { live: Values } | undefined },
>(
  label: string,
  planned: PlannedFeatures,
  cyclesOf: (values: Values) => readonly string[],
  changesWith?: keyof Values & string,
): Column<Rec, never> => {
  const named = (values: Values, live: boolean) =>
    planned.in(cyclesOf(values), live).map(({ id }) => id);
  return derivedColumn<Rec, Column<Rec, never>>(
    {
      ...recordsColumn<Rec, never>(featuresColumnKey, label, planned.all, {
        namedBy: (row) => named(row, row.live),
        readOnly: true,
      }),
      live: (draft) => named(draft.live, true),
    },
    changesWith === undefined ? [] : [changesWith],
  );
};

// What a row's change answers: its stream as saved, or only the change set that recorded it.
export type TabAnswer =
  SavedStream | { changeSetId: string | null } | string | null;

// A discard is apart from other changes since it shows the record at once, before the server
// answers.
export interface TabChanges {
  run: (work: () => Promise<TabAnswer>, done: string) => void;
  discard: (ref: RecordRef) => void;
}

// A row's menu's discarding, resubmitting and publishing of the draft it shows, given the record
// each draft is of, as decisions name it.
export const draftActions = <Row, Draft>(
  refOf: (row: Row, draft: Draft) => RecordRef,
  { run, discard }: TabChanges,
) => ({
  discard: (row: Row, draft: Draft) => {
    discard(refOf(row, draft));
  },
  resubmit: (row: Row, draft: Draft) => {
    run(() => resubmitRecordDraft(refOf(row, draft)), "Resubmitted the draft.");
  },
  publishes: (row: Row, draft: Draft) => ({
    ...noDrafts(),
    records: [refOf(row, draft)],
  }),
});

// How each kind's own draft is named, made once, as rows call it while drawing.
const ownRefOf = {
  release: ({ id }: { id: string }): RecordRef => ({ type: "release", id }),
  "release-stream": ({ id }: { id: string }): RecordRef => ({
    type: "release-stream",
    id,
  }),
};

// A row's menu's discarding and resubmitting of the record's own draft, never its parts'.
export const ownDraftActions = (
  type: keyof typeof ownRefOf,
  changes: TabChanges,
  // The type is always one of the kinds above.
  // eslint-disable-next-line security/detect-object-injection
) => draftActions(ownRefOf[type], changes);

// A record's rows for its details, by its ID, if its rows hold it: as the Draft view shows it beside
// its row, as recordIn gives it, with its draft whatever the view, which its marks are worked out
// from, and as it is live, or, while it is only drafted to be added, as drafted. Live only has none
// of one only drafted to be added.
export interface DetailRows<Row> {
  shown: Row;
  drafted: Row;
  live: Row;
}

export function detailRows<Row extends { id: string; draft?: unknown }>(
  // The record's rows as Drafts & Live and Drafts applied show them, and a row as it is live, if it
  // is.
  rowsAs: (show: "both" | "drafts") => readonly Row[],
  liveOf: (row: Row) => Row | undefined,
  id: string | undefined,
  show: Show,
): DetailRows<Row> | undefined {
  const rows = rowsAs("both");
  const drafted = rows.find((row) => row.id === id);
  if (drafted === undefined) return undefined;
  const live = liveOf(drafted);
  const shown = recordIn(
    rows,
    show !== "live" ? rowsAs(show) : live === undefined ? [] : [live],
    id,
    show,
  );
  if (shown === undefined) return undefined;
  return { shown, drafted, live: live ?? drafted };
}
