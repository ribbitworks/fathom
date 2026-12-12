// SPDX-License-Identifier: Apache-2.0

// How drafts mark the shared table's cells and columns, which waiting drafts it offers to decide,
// and the records shown before they are saved.

import {
  type Choice,
  type Field,
  type FieldDraft,
  type List,
  type Show,
  allOf,
  draftFilterKey,
} from "@fathom/shared";
import { configDraftFields, draftLines } from "./draft-details.tsx";
import { type DraftSelection, decidable, sameValue } from "./drafts.ts";
import type { Phrase } from "./phrase.tsx";
import type { AnyColumn, GridDraft, GridRecord } from "./record-table.ts";
import { besideLive, marksIn } from "./status-mark.tsx";
import { type CellKind, cellKinds } from "./cell-kinds.tsx";
import {
  type DraftLike,
  changedValue,
  partsMark,
  wasWords,
} from "./draft-marks.ts";
import type { CellValue, TableColumn, View } from "./table-view.ts";

// A record added but not saved yet is shown at once under an identifier of the table's own, until
// the server gives its own; until then it cannot be changed. The table goes on naming its row by it,
// so the row keeps its place, and focus, when the server's identifier replaces it.
const pendingPrefix = "pending-";

export const pendingId = () => `${pendingPrefix}${crypto.randomUUID()}`;

export const isPendingId = (id: string) => id.startsWith(pendingPrefix);

export const isPending = (record: GridRecord) => isPendingId(record.id);

// A draft as far as telling whether it leaves its record not live.
export type AddingDraft =
  | {
      action?: string | undefined;
      takesBack?: boolean | undefined;
      shared?: { action: string } | undefined;
      unpublished?: boolean | undefined;
    }
  | undefined;

// Whether a draft is the user's private discard of a published draft adding its record, which is
// still not live.
export const takesBackAdding = (draft: AddingDraft): boolean =>
  draft?.takesBack === true && draft.shared?.action === "created";

// Whether a record is only drafted to be added, so not live: by its own draft, or by the waiting
// draft the user's private discard takes back.
export const notYetLive = (draft: AddingDraft): boolean =>
  draft?.action === "created" || takesBackAdding(draft);

// Whether discarding a draft takes its record away: an addition, the user's own or a submitted one,
// which a discard takes away for everyone at once.
export const discardRemoves = (draft: AddingDraft): boolean =>
  draft?.action === "created" || draft?.shared?.action === "created";

// Whether a record's values cannot change for now, whoever may change it: while it is drafted to be
// removed, until the draft is discarded; while it is being added; or while the user's private
// discard of its waiting addition leaves nothing of theirs to change.
export const heldBack = (record: GridRecord) =>
  record.draft?.action === "deleted" ||
  takesBackAdding(record.draft) ||
  isPending(record);

// Whether a draft changing a record names a column, or the column its values follow from.
export const changedIn = (
  draft: GridDraft,
  column: { key: string; changesWith?: readonly string[] | undefined },
) =>
  draft.changed.includes(column.key) ||
  (column.changesWith?.some((key) => draft.changed.includes(key)) ?? false);

// A column's copy no draft marks, kept so each column has one.
const unmarkedCopies = new WeakMap<object, object>();

// The column as it marks a record's cell, given the record as its draft has it: changing with no
// other column where the draft leaves the value shown as it is live.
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
  const unmarked = { ...column, changesWith: [] };
  unmarkedCopies.set(column, unmarked);
  return unmarked;
}

// The draft a Live row marks the live values of. A private discard lists no changes of its own, so the
// values its published draft changes, still waiting, are marked as well.
export const liveRowDraft = <Draft extends GridDraft>(draft: Draft): Draft =>
  draft.shared === undefined
    ? draft
    : {
        ...draft,
        changed: [...new Set([...draft.changed, ...draft.shared.changed])],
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
  column: { key: string; changesWith?: readonly string[] | undefined },
): boolean {
  if (draft === undefined || draft.action === "deleted") return false;
  return draft.action === "created" || changedIn(draft, column);
}

// The draft a value in a column is marked with, when the record's draft changes it.
export const cellDraft = (
  draft: GridDraft | undefined,
  column: { key: string; changesWith?: readonly string[] | undefined },
) => changedValue(draft, column.key, ...(column.changesWith ?? []));

// The draft a cell is marked with as a whole: none where its content marks its own parts.
export const wholeCellDraft = (
  draft: GridDraft | undefined,
  column: {
    key: string;
    changesWith?: readonly string[] | undefined;
    marksParts?: boolean | undefined;
  },
) => (column.marksParts === true ? undefined : cellDraft(draft, column));

// Who changed a value a draft changes, as the draft names them.
export function changedBy(
  draft: GridDraft | undefined,
  column: { key: string; changesWith?: readonly string[] | undefined },
): string | undefined {
  const by = new Map(Object.entries(draft?.changedBy ?? {}));
  const key = [column.key, ...(column.changesWith ?? [])].find((each) =>
    by.has(each),
  );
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
  column: { key: string; changesWith?: readonly string[] | undefined },
): Draft | undefined {
  return [column.key, ...(column.changesWith ?? [])]
    .map((key) => cellDrafts?.get(key))
    .find((draft) => draft !== undefined);
}

// The draft that marks a record's cell: another record's that changes its value, else the row's own.
export function markingDraftOf<Draft>(
  record: {
    draft?: Draft | undefined;
    cellDrafts?: ReadonlyMap<string, Draft> | undefined;
  },
  column: { key: string; changesWith?: readonly string[] | undefined },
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

// The drafts renaming choices, by the choice's identifier, from every list with its drafts.
export function choiceRenamings(
  lists: readonly List[],
): ReadonlyMap<string, Renaming> {
  return new Map(
    lists.flatMap(({ choices }) =>
      choices.flatMap(({ id, draft }): [string, Renaming][] => {
        const renaming = renamingOf(draft, "label", draft?.live.label);
        return renaming === undefined ? [] : [[id, renaming]];
      }),
    ),
  );
}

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
  column: {
    key: string;
    changesWith?: readonly string[] | undefined;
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

// Under a private change over a published draft, whether a column's value comes from that draft:
// it changes the value, and the private change leaves it as that draft has it.
export const fromShared = <Rec>(
  column: { value: (record: Rec) => unknown },
  record: Rec,
  shared: Rec,
  live: Rec,
): boolean =>
  sameValue(column.value(record), column.value(shared)) &&
  sharedChanges(column, shared, live);

// What a private change over a published draft changes itself, as its row rings them: each change
// but those whose column takes its value from that draft. A change with no column stays.
export const ownChanges = <Rec, Change extends { key: string }>(
  changes: readonly Change[],
  columns: readonly { key: string; value: (record: Rec) => unknown }[],
  record: Rec,
  shared: Rec | undefined,
  live: Rec | undefined,
): Change[] =>
  shared === undefined || live === undefined
    ? [...changes]
    : changes.filter(({ key }) => {
        const column = columns.find((each) => each.key === key);
        return (
          column === undefined || !fromShared(column, record, shared, live)
        );
      });

// Whether a published draft a private change stands over changes a column's value.
export const sharedChanges = <Rec>(
  column: { value: (record: Rec) => unknown },
  shared: Rec,
  live: Rec,
): boolean => !sameValue(column.value(shared), column.value(live));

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
          reason: draft.reason,
        },
      };
