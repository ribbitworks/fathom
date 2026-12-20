// SPDX-License-Identifier: Apache-2.0

// How drafts mark the shared table's cells and columns, which waiting drafts it offers to decide,
// and the records shown before they are saved.

import {
  type Choice,
  type Field,
  type FieldDraft,
  type List,
  type Person,
  type Show,
  allOf,
  draftFilterKey,
  draftRemoves,
  takenBack,
} from "@fathom/shared";
import { configDraftFields, draftLines } from "./draft-details.tsx";
import { type DraftSelection, decidable, sameValue } from "./drafts.ts";
import type { Phrase } from "./phrase.tsx";
import { asPublishedDraft, liveUnderShared } from "./published-drafts.ts";
import type { AnyColumn, GridDraft, GridRecord } from "./record-table.ts";
import { marksIn } from "./status-mark.tsx";
import { type CellKind, cellKinds } from "./cell-kinds.tsx";
import {
  type DraftLike,
  changedValue,
  partsMark,
  takesBackAdding,
  wasWords,
  besideLive,
} from "./draft-marks.ts";
import type { CellValue, TableColumn, View } from "./table-view.ts";
import { keptFor } from "./today.ts";

// A record added but not saved yet is shown at once under an identifier of the table's own, until
// the server gives its own; until then it cannot be changed. The table goes on naming its row by it,
// so the row keeps its place, and focus, when the server's identifier replaces it.
const pendingPrefix = "pending-";

export const pendingId = () => `${pendingPrefix}${crypto.randomUUID()}`;

export const isPendingId = (id: string) => id.startsWith(pendingPrefix);

export const isPending = (record: GridRecord) => isPendingId(record.id);

// Whether a record's values cannot change for now, whoever may change it: while it is drafted to be
// removed, until the draft is discarded; while it is being added; or while the user's private
// discard of its waiting addition leaves nothing of theirs to change.
export const heldBack = (record: GridRecord) =>
  draftRemoves(record) || takesBackAdding(record.draft) || isPending(record);

// Why a record held back can't be changed, where nothing else on it says so: one whose removal was
// rejected stays as it is live until its draft is discarded.
export const heldBackWhy = (record: GridRecord): string | undefined =>
  draftRemoves(record) && takenBack(record.draft)
    ? "Its removal was rejected. Discard the draft to change it."
    : undefined;

// A column as a draft marks it: its key, the fields its values follow from, and whether it is the
// copy no draft of the record marks, as markedFor gives it.
export interface MarkedColumn {
  key: string;
  changesWith?: readonly string[] | undefined;
  unmarked?: boolean | undefined;
}

// The fields a column's value is read from: its own, and those its values follow from.
export const readsOf = (column: MarkedColumn): readonly string[] => [
  column.key,
  ...(column.changesWith ?? []),
];

// The fields whose change by the record's own draft marks a column: none for its unmarked copy.
const keysOf = (column: MarkedColumn): readonly string[] =>
  column.unmarked === true ? [] : readsOf(column);

// Whether a draft changing a record names a column, or the column its values follow from.
export const changedIn = (draft: GridDraft, column: MarkedColumn) =>
  keysOf(column).some((key) => draft.changed.includes(key));

// A column's copy no draft marks, kept so each column has one.
const unmarkedCopies = new WeakMap<object, object>();

// The column as it marks a record's cell, given the record as its draft has it: marked by none of the
// fields it reads where the draft leaves the value shown as it is live.
export function markedFor<
  Rec,
  Col extends {
    changesWith?: readonly string[] | undefined;
    keepsLive?: ((record: Rec) => boolean) | undefined;
  },
>(column: Col, record: Rec | undefined): Col {
  if (record === undefined || column.keepsLive?.(record) !== true) {
    return column;
  }
  const known = unmarkedCopies.get(column);
  if (known !== undefined) return known as Col;
  const unmarked = { ...column, unmarked: true };
  unmarkedCopies.set(column, unmarked);
  return unmarked;
}

// Whether a record's own draft leaves a value as it is live: only a change, and not a private discard
// of a published draft, which holds others' values.
export const leavesLive = <Draft extends GridDraft>(
  draft: Draft | undefined,
  drafted: () => unknown,
  live: (draft: Draft) => unknown,
): boolean =>
  draft?.action === "changed" &&
  draft.takesBack !== true &&
  sameValue(drafted(), live(draft));

// A column whose value a record's draft may leave as it is live though it changes a field the value
// is read from: the draft marks it only where the value as drafted differs from the value as live.
// Naming the fields it reads keeps a draft changing only them out of the row's slot.
export function derivedColumn<
  Rec extends GridRecord,
  Col extends Pick<TableColumn<Rec>, "value"> & {
    live: (draft: NonNullable<Rec["draft"]>, record?: Rec) => CellValue;
  },
>(column: Col, reads: readonly string[] = []): Col & DerivedMarks<Rec> {
  return {
    ...column,
    changesWith: reads,
    keepsLive: keptFor((record: Rec) =>
      leavesLive(
        record.draft,
        () => column.value(record),
        (draft) => column.live(draft, record),
      ),
    ),
  };
}

interface DerivedMarks<Rec> {
  changesWith: readonly string[];
  keepsLive: (record: Rec) => boolean;
}

// Whether a record's draft marks a column's value, as the column's cell marks it.
export const marksColumn = <Rec>(
  draft: GridDraft,
  column: MarkedColumn & {
    keepsLive?: ((record: Rec) => boolean) | undefined;
  },
  record: Rec | undefined,
): boolean => changedIn(draft, markedFor(column, record));

// The draft a Live row marks the live values of. A private discard lists no changes of its own, so the
// values its published draft changes, still waiting, are marked as well, with the record's values of
// those the private change puts back as they are live.
export const liveRowDraft = <Draft extends GridDraft>(
  draft: Draft,
  record?: object,
): Draft =>
  draft.shared === undefined
    ? draft
    : {
        ...draft,
        changed: [...new Set([...draft.changed, ...draft.shared.changed])],
        ...(record === undefined
          ? {}
          : { live: liveUnderShared(draft, record) }),
      };

// The draft a record's values are marked by in a view: live only, those of the live values, as its
// Live row marks them.
export const markingDraft = <Draft extends GridDraft>(
  draft: Draft | undefined,
  show: Show,
): Draft | undefined =>
  show === "live" && draft !== undefined ? liveRowDraft(draft) : draft;

// Whether a draft gives a column a new value: every column of a record added, and those a change
// names. A removal shows the record as it is.
export function draftChanges(
  draft: GridDraft | undefined,
  column: MarkedColumn,
): boolean {
  if (draft === undefined || draftRemoves({ draft })) return false;
  return draft.action === "created" || changedIn(draft, column);
}

// Whether a change to a record marks each record a column lists that it adds or takes away, in place
// of the cell as a whole; a new record's cells are all marked.
export const listsRecords = (
  draft: GridDraft | undefined,
  column: { parts?: unknown },
): boolean => column.parts !== undefined && draft?.action === "changed";

// Whether a draft marks a cell as changed as a whole.
export const changesCell = (
  draft: GridDraft | undefined,
  column: MarkedColumn & { parts?: unknown },
): boolean => draftChanges(draft, column) && !listsRecords(draft, column);

// The draft a value in a column is marked with, when the record's draft changes it.
export const cellDraft = (draft: GridDraft | undefined, column: MarkedColumn) =>
  changedValue(draft, ...keysOf(column));

// The draft a cell is marked with as a whole: none where its content marks its own parts.
export const wholeCellDraft = (
  draft: GridDraft | undefined,
  column: MarkedColumn & { marksParts?: boolean | undefined },
) => (column.marksParts === true ? undefined : cellDraft(draft, column));

// Who changed a value a draft changes, as the draft names them.
export function changedBy(
  draft: GridDraft | undefined,
  column: MarkedColumn,
): string | undefined {
  const by = new Map(Object.entries(draft?.changedBy ?? {}));
  const key = keysOf(column).find((each) => by.has(each));
  if (key === undefined) return undefined;
  return by.get(key) ?? "Fathom";
}

// What a column's draft may change while its cells stay as they are.
export const headingOnly = new Set(["name", "required"]);

// A column's live name, shown under its drafted one, when its draft renames it and changes nothing
// its cells show, and drafts are shown beside live.
export function liveName(
  column: AnyColumn,
  show: View["show"],
): string | undefined {
  const draft = column.field?.draft;
  return besideLive(show) &&
    draft?.action === "changed" &&
    draft.changed.includes("name") &&
    draft.changed.every((key) => headingOnly.has(key))
    ? draft.live.name
    : undefined;
}

// A column's name in the published draft under the user's private change, with that draft, where
// the two names differ. It shows between them only where liveName shows the live name.
export function waitingName(column: AnyColumn, show: View["show"]) {
  const live = liveName(column, show);
  const waiting =
    live === undefined
      ? undefined
      : overShared(column.field?.draft, "name", {
          value: column.field?.name,
          live,
        }).waiting;
  return waiting && { name: String(waiting.value), draft: waiting.draft };
}

// The state a row's tint shows: of its own draft and the drafts of other records marking its
// values, waiting while any waits, and rejected only once every one was, as a record's parts' mark
// is.
export const rowState = (
  draft: DraftLike | undefined,
  cellDrafts: ReadonlyMap<string, DraftLike> | undefined,
) => partsMark([draft, ...(cellDrafts?.values() ?? [])])?.state;

// What a table is filtered by besides its columns: whether each record has a draft, waiting or
// rejected, as its row's state says.
export const draftColumn: TableColumn<GridRecord> = {
  key: draftFilterKey,
  label: "Draft",
  kind: "choice",
  choices: [
    { id: "waiting", label: "Waiting" },
    { id: "rejected", label: "Rejected" },
  ],
  multiple: false,
  emptyLabel: "No draft",
  value: (record) => {
    const state = rowState(record.draft, record.cellDrafts);
    return state === undefined ? [] : [state];
  },
};

// What a column's draft changes, field by field, with lists named rather than identified.
export function fieldDraftLines(
  field: Field,
  lists: readonly List[],
): Phrase[] {
  const draft = field.draft as FieldDraft;
  // A column's list, live or drafted, is always among the lists.
  const named = (value: unknown) =>
    (lists.find(({ id }) => id === value) as List).name;
  return draftLines(
    draft,
    configDraftFields(draft, field).map((one) =>
      one.key === "listId"
        ? {
            ...one,
            field: {
              ...one.field,
              oldValue: named(one.field.oldValue),
              newValue: named(one.field.newValue),
            },
          }
        : one,
    ),
  );
}

// The waiting drafts among the records and columns given that the role may decide now: never one
// held by someone else, not yet published, or of a kind the role doesn't approve.
export function waitingDrafts<Rec extends GridRecord>(
  records: readonly Rec[],
  fields: readonly Field[],
  {
    decidableRow,
    approvesRecord,
    approvesColumn,
    draftsOf,
  }: {
    decidableRow: (record: Rec) => boolean;
    approvesRecord: (record: Rec) => boolean;
    approvesColumn: (field: Field) => boolean;
    draftsOf: (ids: string[]) => DraftSelection;
  },
): DraftSelection {
  return {
    ...draftsOf(
      records
        .filter((record) => decidableRow(record) && approvesRecord(record))
        .map(({ id }) => id),
    ),
    columns: fields
      .filter((field) => decidable(field) && approvesColumn(field))
      .map(({ id }) => id),
  };
}

// The draft that marks a cell in place of its row's, where another record's draft changes its
// value: by the column's key, or the column its values follow from.
export function cellDraftOf<Draft>(
  cellDrafts: ReadonlyMap<string, Draft> | undefined,
  column: MarkedColumn,
): Draft | undefined {
  return readsOf(column)
    .map((key) => cellDrafts?.get(key))
    .find((draft) => draft !== undefined);
}

// The draft that marks a record's cell: another record's that changes its value, else the row's own.
export function markingDraftOf<Draft>(
  record: {
    draft?: Draft | undefined;
    cellDrafts?: ReadonlyMap<string, Draft> | undefined;
  },
  column: MarkedColumn,
): Draft | undefined {
  return cellDraftOf(record.cellDrafts, column) ?? record.draft;
}

// A choice's draft renaming it, as it marks a value holding the choice: its mark, who renamed it,
// and the choice's live name.
export interface Renaming {
  draft: DraftLike;
  by: string | undefined;
  live: string | undefined;
  // What the whole value was, where it isn't the live names of the choices it holds.
  was?: string;
}

// A draft's renaming of the field given, if it changes it.
export function renamingOf(
  draft: GridDraft | undefined,
  field: string,
  live: string | undefined,
): Renaming | undefined {
  const mark = changedValue(draft, field);
  return mark === undefined
    ? undefined
    : { draft: mark, by: changedBy(draft, { key: field }), live };
}

// The drafts renaming the items given, by each item's identifier, from the field naming it.
function renamingsOf<
  Item extends { id: string; draft?: GridDraft | undefined },
>(
  items: readonly Item[],
  field: string,
  liveName: (draft: NonNullable<Item["draft"]>) => string | undefined,
): ReadonlyMap<string, Renaming> {
  return new Map(
    items.flatMap(({ id, draft }): [string, Renaming][] => {
      const renaming =
        draft === undefined
          ? undefined
          : renamingOf(draft, field, liveName(draft));
      return renaming === undefined ? [] : [[id, renaming]];
    }),
  );
}

// The drafts renaming choices, by the choice's identifier, from every list with its drafts.
export const choiceRenamings = (
  lists: readonly List[],
): ReadonlyMap<string, Renaming> =>
  renamingsOf(
    lists.flatMap(({ choices }) => choices),
    "label",
    (draft) => draft.live.label,
  );

// The drafts renaming the feature teams people are on, by team, for the values naming them.
export const teamRenamings = (
  people: readonly Pick<Person, "featureTeams">[],
): ReadonlyMap<string, Renaming> =>
  renamingsOf(
    people.flatMap(({ featureTeams = [] }) => featureTeams),
    "name",
    (draft) => draft.live.name,
  );

// The identifiers a choice or Record cell holds.
export const chosenIds = (value: CellValue): readonly string[] => {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value : [];
};

// The one mark of several drafts changing a value: a waiting one, credited to everyone who made them.
export function oneMarkOf(found: readonly Renaming[]): Renaming | undefined {
  const [first] = found;
  if (first === undefined) return undefined;
  const by = [...new Set(found.flatMap((one) => one.by ?? []))];
  return {
    ...(found.find(({ draft }) => draft.state === "waiting") ?? first),
    by: by.length === 0 ? undefined : allOf(by),
  };
}

// The renaming that marks a value, where its cell doesn't mark its own parts and no draft the view
// marks, of its record or another, changes the value itself: another record's draft changing it, or
// else, in a column of choices, the renaming of a choice it holds, as one mark.
export function renamedValue(
  renamings: ReadonlyMap<string, Renaming>,
  column: MarkedColumn & {
    marksParts?: boolean | undefined;
    choices: readonly Choice[];
  },
  value: CellValue,
  marked: GridDraft | undefined,
  show: Show,
  // The draft of another record changing the value itself, as the column finds it.
  elsewhere?: Renaming,
): Renaming | undefined {
  if (column.marksParts === true || marksIn(cellDraft(marked, column), show)) {
    return undefined;
  }
  if (elsewhere !== undefined) return elsewhere;
  return column.choices.length === 0
    ? undefined
    : oneMarkOf(chosenIds(value).flatMap((id) => renamings.get(id) ?? []));
}

// A column's choices under their live names.
export const withLiveNames = <Named extends { choices: readonly Choice[] }>(
  column: Named,
  renamings: ReadonlyMap<string, Renaming>,
): Named =>
  renamings.size > 0 && column.choices.some(({ id }) => renamings.has(id))
    ? {
        ...column,
        choices: column.choices.map((choice) => ({
          ...choice,
          label: renamings.get(choice.id)?.live ?? choice.label,
        })),
      }
    : column;

// What a value holding renamed choices was, for its rename's tip: each choice under its live name.
export const renamedWas = (
  column: Parameters<CellKind["inWords"]>[0] & Pick<AnyColumn, "kind">,
  value: CellValue,
  renamings: ReadonlyMap<string, Renaming>,
  renamed?: Renaming,
) =>
  wasWords(
    renamed?.was ??
      cellKinds[column.kind].inWords(withLiveNames(column, renamings), value),
  );

// Whether a published draft changes a value, given the value as it has it and as it is live.
const changesValue = (shared: unknown, live: unknown): boolean =>
  !sameValue(shared, live);

// Under a private change over a published draft, whether a value comes from that draft: it changes
// the value, and the private change leaves it as that draft has it.
const givesValue = (value: unknown, shared: unknown, live: unknown): boolean =>
  sameValue(value, shared) && changesValue(shared, live);

// A column's value of a record, and the record's name where the value is its identifier.
type ValueColumn<Rec> = {
  value: (record: Rec) => unknown;
  recordName?: ((record: Rec) => string) | undefined;
};

// Under a private change over a published draft, whether a column's value comes from that draft:
// it changes the value, every value of a record it adds, and the private change leaves it as that
// draft has it.
export const fromShared = <Rec>(
  column: ValueColumn<Rec>,
  record: Rec,
  shared: Rec,
  live: Rec | undefined,
): boolean =>
  !showsOtherwise(column, record, shared) &&
  (live === undefined || sharedChanges(column, shared, live));

// What a private change over a published draft changes itself, as its row rings them: each change
// but those whose column takes its value from that draft. A change with no column stays.
export const ownChanges = <Rec, Change extends { key: string }>(
  changes: readonly Change[],
  columns: readonly (ValueColumn<Rec> & { key: string })[],
  record: Rec,
  shared: Rec | undefined,
  live: Rec | undefined,
): Change[] =>
  shared === undefined
    ? [...changes]
    : changes.filter(({ key }) => {
        const column = columns.find((each) => each.key === key);
        return (
          column === undefined || !fromShared(column, record, shared, live)
        );
      });

// Whether a published draft a private change stands over changes a column's value.
export const sharedChanges = <Rec>(
  column: ValueColumn<Rec>,
  shared: Rec,
  live: Rec,
): boolean => showsOtherwise(column, shared, live);

// Whether a column shows two records otherwise: by their values, or by their names in a column of
// their identifiers, since a rename leaves the identifier as it is.
const showsOtherwise = <Rec>(
  column: ValueColumn<Rec>,
  one: Rec,
  other: Rec,
): boolean =>
  !sameValue(column.value(one), column.value(other)) ||
  column.recordName?.(one) !== column.recordName?.(other);

// The published draft the user's private change stands over, if any.
export const sharedUnder = <Shared>(
  draft: { unpublished?: boolean | undefined; shared?: Shared } | undefined,
): Shared | undefined =>
  draft?.unpublished === true ? draft.shared : undefined;

// A field under the user's private change over a published draft, as a panel's value or a column's
// name shows it: marked by that draft where it holds the value as that draft gives it, or by the
// private change, with that draft's value waiting between it and live where the two differ. A field
// that draft leaves as it is live is the private change's alone.
export function overShared<Draft extends GridDraft>(
  draft: Draft | undefined,
  key: string,
  { value, live }: { value: unknown; live: unknown },
): { draft: Draft | undefined; waiting?: { value: unknown; draft: Draft } } {
  const shared = sharedUnder(draft);
  if (draft === undefined || shared?.changed.includes(key) !== true)
    return { draft };
  const waiting: unknown = Object.entries(shared.fields).find(
    ([field]) => field === key,
  )?.[1];
  if (!changesValue(waiting, live)) return { draft };
  const published = asPublishedDraft(draft, shared);
  return givesValue(value, waiting, live)
    ? { draft: published }
    : { draft, waiting: { value: waiting, draft: published } };
}

// What a row's private change stands over, for a table that makes the row as everyone else sees it
// itself: that row's draft, with its values shaped as the row's live ones; none without a draft.
export const sharedBeside = (
  draft: GridDraft | undefined,
  fields: NonNullable<GridDraft["shared"]>["fields"],
): Pick<GridDraft, "shared"> =>
  draft === undefined
    ? {}
    : {
        shared: {
          action: draft.action,
          state: draft.state,
          fields,
          changed: draft.changed,
          changedBy: draft.changedBy,
          reason: draft.reason,
          madeBy: draft.madeBy,
          madeAs: draft.madeAs,
          editors: draft.editors,
        },
      };
