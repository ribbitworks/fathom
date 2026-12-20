// SPDX-License-Identifier: Apache-2.0

// The Drafts page's table, on the shared table: a row for each draft the reader sees.

import {
  areaWords,
  capitalized,
  type Decided,
  type DecidedKind,
  type DraftKind,
  type DraftsTab,
  type DraftsColumn,
  draftsColumnClasses,
  draftsTabSchema,
  type Permission,
} from "@fathom/shared";
import { otherApproverWords, waitingWords } from "./draft-details.tsx";
import { joined, noDrafts } from "./drafts.ts";
import type { Entry } from "./draft-entry.ts";
import { placeAddress, placeKey } from "./draft-places.ts";
import { lightPhrasesChars, PhraseList, phraseText } from "./phrase.tsx";
import { fieldColumn } from "./grid-columns.tsx";
import {
  type Column,
  type GridDraft,
  type GridRecord,
  fixedClassExport,
  readOnlyTableParts,
  type RecordTable,
} from "./record-table.ts";
import { byChoice } from "./choice-grouping.ts";
import { factBoxes, WaitingDot } from "./status-mark.tsx";
import type { View } from "./table-view.ts";
import { streamNames } from "./releases.ts";
import { dayOf } from "./today.ts";
import { formatDay } from "./day-formats.ts";
import { tipAttribute } from "./table-tips.tsx";
import { privateWord } from "./draft-marks.ts";

export interface DraftRow extends GridRecord {
  draft: GridDraft & { live: object };
  record: string;
  change: string;
  changes: string;
  // The whole change, a phrase to a line, as the cell's tip gives it; undefined for none.
  changesTip: string | undefined;
  type: string;
  area: string;
  madeBy: string;
  drafted: string;
  reason: string;
  heldAt?: string | undefined;
  state: string;
  entry: Entry;
  // Why the draft can't be decided now, beyond whose it is, shown after its record.
  facts: string[];
}

// What each kind of record is called in the Type column.
const typeNames: Record<DraftKind, string> = {
  person: "Person",
  "planned-hire": "Planned hire",
  "feature-team": "Feature team",
  list: "List",
  "list-item": "Choice",
  "choice-order": "Order of choices",
  field: "Column",
  "release-stream": capitalized(streamNames.one),
  "cycle-pattern": "Cycles",
  release: "Release",
  feature: "Feature",
  customer: "Customer",
  proposal: "Proposal",
  project: "Project",
  milestone: "Milestone",
  activity: "Activity",
  allocation: "Allocation",
  "planning-settings": "Planning settings",
};

// The areas whose Approvers decide a draft, as the Area column names them.
export const areaOf = (decided: Decided): string =>
  capitalized(areaWords(decided));

// Whether a draft's row changes its record, rather than adding, removing, reordering, discarding or
// setting back.
export const changesRecord = (row: Pick<DraftRow, "change">): boolean =>
  row.change === changeNames.changed;

const changeNames = {
  created: "Added",
  changed: "Changed",
  deleted: "Removed",
  reordered: "Reordered",
  discarded: "Discarded",
  setBack: "Set back",
} as const;

const stateNames = {
  waiting: "Waiting",
  rejected: "Rejected",
  unpublished: privateWord,
} as const;

const choicesOf = (labels: readonly string[]) =>
  labels.map((label) => ({
    id: label,
    label,
    description: "",
    retired: false,
  }));

// A rejection gives a draft back to its maker as a private change that is still rejected.
const stateOf = (one: Entry) =>
  one.unpublished && one.state !== "rejected"
    ? stateNames.unpublished
    : stateNames[one.state];

// A row for each draft, the facts that hold it shown only to those who could otherwise decide it.
export function draftRows(
  entries: readonly Entry[],
  {
    waits,
    choosable,
    unseen,
    needsOtherApproval,
    held = new Map(),
  }: Record<
    "waits" | "choosable" | "needsOtherApproval",
    (one: Entry) => boolean
  > & {
    unseen: (one: Entry) => string | undefined;
    // Why each of the user's private changes waits for another's draft, by key.
    held?: ReadonlyMap<string, { reason: string; submittedAt: string }>;
  },
): DraftRow[] {
  return entries.map((one) => {
    const waiting = one.unpublished ? held.get(one.key) : undefined;
    const phrases = one.details.map(phraseText);
    return {
      id: one.key,
      draft: {
        // A new order changes the list it orders.
        action: one.action ?? "changed",
        changed: [],
        state: one.state,
        reason: one.reason,
        unpublished: one.unpublished,
        takesBack: one.takesBack === true,
        setsBack: one.setsBack === true,
        madeBy: one.who,
        needsOtherApprover: one.needsOtherApprover,
        discardable: one.discardable,
        live: {},
      },
      record: one.name,
      change:
        one.setsBack === true
          ? changeNames.setBack
          : one.takesBack === true
            ? changeNames.discarded
            : one.action === undefined
              ? changeNames.reordered
              : changeNames[one.action],
      changes: phrases.join("; "),
      changesTip: phrases.length === 0 ? undefined : phrases.join("\n"),
      type: typeNames[one.kind],
      area: areaOf(one.decided),
      madeBy: one.who,
      drafted: one.madeAt === null ? "" : dayOf(one.madeAt),
      reason: [waiting?.reason, one.reason]
        .filter((part) => part !== undefined && part !== "")
        .join(" "),
      heldAt: waiting?.submittedAt,
      state: stateOf(one),
      entry: one,
      facts:
        one.state === "waiting" && !one.unpublished && choosable(one)
          ? [
              ...(waits(one) ? [waitingWords] : []),
              ...(one.needsOtherApprover ||
              unseen(one) !== undefined ||
              needsOtherApproval(one)
                ? [otherApproverWords]
                : []),
            ]
          : [],
    };
  });
}

const inOrderSeen = (values: readonly string[]) => [...new Set(values)];

// The table's columns, its choices those the rows hold, in a steady order.
export function draftColumns(
  rows: readonly DraftRow[],
  tab: DraftsTab = "all",
): Column<DraftRow, never>[] {
  const column = (
    key: DraftsColumn & keyof DraftRow,
    kind: "text" | "date" | "choice",
    choices: readonly string[] = [],
  ) =>
    fieldColumn<DraftRow, never>(key, kind, {
      // The key is always one of Drafts' columns.
      // eslint-disable-next-line security/detect-object-injection
      label: draftsColumnClasses[key].name,
      required: kind !== "text",
      multiple: false,
      choices: choicesOf(choices),
    });
  const entriesShown = (Object.keys(typeNames) as DraftKind[]).flatMap((kind) =>
    rows.flatMap(({ entry }) => (entry.kind === kind ? [entry] : [])),
  );
  const kindsShown = (pick: (entry: Entry) => string) =>
    inOrderSeen(entriesShown.map(pick));
  const recordFacts = factBoxes<DraftRow>(({ facts }) => facts);
  return [
    {
      ...column("record", "text"),
      required: true,
      colour: ({ entry }) => entry.colour ?? null,
      mark: recordFacts.boxes,
      trailingChars: recordFacts.trailingChars,
    },
    column("change", "choice", Object.values(changeNames)),
    column("state", "choice", Object.values(stateNames)),
    {
      ...column("changes", "text"),
      content: ({ entry }) => <PhraseList phrases={entry.details} light />,
      trailingChars: ({ entry }) => lightPhrasesChars(entry.details),
      tip: ({ changesTip }) => changesTip,
    },
    column(
      "type",
      "choice",
      // The kind is always one of the fixed kinds.
      // eslint-disable-next-line security/detect-object-injection
      kindsShown(({ kind }) => typeNames[kind]),
    ),
    column(
      "area",
      "choice",
      kindsShown(({ decided }) => areaOf(decided)),
    ),
    // One's own changes are always one's own.
    ...(tab === "unpublished"
      ? []
      : [
          column(
            "madeBy",
            "choice",
            inOrderSeen(rows.map(({ madeBy }) => madeBy)).sort((one, other) =>
              one.localeCompare(other),
            ),
          ),
        ]),
    // A draft with no time recorded has no day.
    {
      ...column("drafted", "date"),
      required: false,
      breaksDown: false,
    },
    {
      ...column("reason", "text"),
      // A column cut at its widest still names the waiting draft in full in the tip.
      content: ({ reason, heldAt }) =>
        heldAt === undefined ? (
          reason
        ) : (
          <span
            {...{
              [tipAttribute]: `${reason} Submitted ${formatDay(dayOf(heldAt))}.`,
            }}
          >
            <WaitingDot />
            {reason}
          </span>
        ),
    },
  ];
}

export const draftColumnOrder = draftColumns([]).map(({ key }) => key);

const groupedBy = ["change", "type", "area", "madeBy", "state"];

export const draftsTabNames: Record<DraftsTab, string> = {
  decide: "To decide",
  unpublished: privateWord,
  all: "All drafts",
};

// The tabs a role sees, in order: To decide for a role that approves drafts, Private for one
// that makes them, and All drafts for all; the first opens when the view names none.
export const tabsFor = (
  approves: readonly DecidedKind[],
  makesDrafts: boolean,
): DraftsTab[] =>
  draftsTabSchema.options.filter(
    (tab) =>
      (tab !== "decide" || approves.length > 0) &&
      (tab !== "unpublished" || makesDrafts),
  );

// The tab a view shows, of those the role sees.
export function draftsTabOf(
  view: View,
  shown: readonly DraftsTab[],
): DraftsTab {
  const named = draftsTabSchema.safeParse(view.choices?.tab);
  return named.success && shown.includes(named.data)
    ? named.data
    : (shown[0] ?? "all");
}

// The view on a tab, keeping the rest of the view; the first tab is named by none.
export function viewOnTab(
  view: View,
  tab: DraftsTab,
  shown: readonly DraftsTab[],
): View {
  const others = Object.entries(view.choices ?? {}).filter(
    ([key]) => key !== "tab",
  );
  const kept = Object.fromEntries(
    tab === shown[0] ? others : [...others, ["tab", tab]],
  );
  return {
    ...view,
    choices: Object.keys(kept).length === 0 ? undefined : kept,
  };
}

// Whether a draft is on a tab: one the reader may decide now on To decide, one's own unpublished
// changes on Private, and every published draft on All drafts.
export function isOnTab(
  tab: DraftsTab,
  row: DraftRow,
  decidesNow: (row: DraftRow) => boolean,
): boolean {
  if (tab === "unpublished") return row.entry.unpublished;
  if (row.entry.unpublished) return false;
  return tab === "all" || decidesNow(row);
}

// The drafts a set of rows names, all together.
export const selectionOf = (rows: readonly DraftRow[]) =>
  rows.reduce((all, { entry }) => joined(all, entry.selects), noDrafts());

// The table of drafts, read only, the rows' own drafts decided from their menus.
export function draftsTable({
  rows,
  decidable,
  tab = "all",
  onOpen,
  permissions,
}: {
  rows: readonly DraftRow[];
  // The role's, which say the classes an export's What changes and Reason hold.
  permissions: readonly Permission[];
  // Whether a row's draft can be decided now: waiting, published, and not waiting on a
  // rejected draft.
  decidable: (row: DraftRow) => boolean;
  tab?: DraftsTab;
  // Shows a draft's details beside the table.
  onOpen?: (row: DraftRow) => void;
}): RecordTable<DraftRow, never, undefined> {
  const columns = draftColumns(rows, tab);
  const byId = new Map(rows.map((row) => [row.id, row]));
  return {
    ...readOnlyTableParts,
    label: "Drafts",
    one: "draft",
    noun: "drafts",
    none: "No drafts",
    nameOf: (row) => row.record,
    nameColumn: "record",
    keyOf: ({ entry }) => placeKey(entry.place),
    addressOf: ({ entry }) => placeAddress(entry.place),
    columnsFor: () => columns,
    liveRecords: () => [],
    exported: fixedClassExport("drafts", permissions),
    drafts: (ids) => selectionOf(ids.flatMap((id) => byId.get(id) ?? [])),
    decidable,
    ...(onOpen === undefined ? {} : { showDetails: onOpen }),
    slotMarksOnly: true,
    discardTakesRow: true,
    groupings: columns
      .filter(({ key }) => groupedBy.includes(key))
      .map((column) =>
        byChoice(column, column.key === "madeBy" ? { holds: "names" } : {}),
      ),
  };
}
