// SPDX-License-Identifier: Apache-2.0

// Records and columns as they are live, or as a choice of the Draft menu shows them.

import {
  type ColumnValue,
  type ColumnValueMap,
  columnValueMaps,
  columnValueMapsOf,
  type Field,
  type HeldColumnValues,
  type List,
  optionalColumnValueMaps,
  type SomeColumnValues,
  type Show,
  withoutRemovals,
} from "@fathom/shared";
import { columnValueFields, withoutColumnValues } from "./added-columns.ts";
import { addedByDraft, pendingDraft } from "./drafts.ts";
import {
  discardRemoves,
  notYetLive,
  ownChanges,
  takesBackAdding,
} from "./grid-drafts.ts";
import { draftedLists, liveLists } from "./lists.ts";
import type { CountedDrafts } from "./metrics-panel.tsx";
import type { CellRecord, GridRecord } from "./record-table.ts";
import { besideLive } from "./status-mark.tsx";
import type { TableColumn } from "./table-view.ts";

// A record with a draft that can be undone: what it does, and the fields it changes.
interface Undoable {
  draft?:
    | {
        action: "created" | "changed" | "deleted";
        changed: readonly string[];
        takesBack?: boolean | undefined;
        shared?: { action: "created" | "changed" | "deleted" } | undefined;
      }
    | undefined;
}

// Records as they are live, without drafts: those only drafted to be added are left out, and each
// built-in detail, by the keys given, and each added column a draft changes has its live value back.
export function liveRecordsBy<Rec extends Undoable>(
  records: readonly Rec[],
  whenChanged: (
    record: Rec,
    draft: NonNullable<Rec["draft"]>,
    withoutDraft: Rec,
  ) => Rec,
): Rec[] {
  return records.flatMap((record): Rec[] => {
    const { draft, ...rest } = record;
    if (draft === undefined) return [record];
    if (notYetLive(draft)) return [];
    if (draft.action === "deleted") return [rest as Rec];
    return [whenChanged(record, draft, rest as Rec)];
  });
}

// A record with each field its draft changes put back as the draft keeps it live, by the field's name.
export const withLiveFields = <
  Rec extends Undoable & { draft?: { live: object } | undefined },
>(
  _record: Rec,
  draft: NonNullable<Rec["draft"]>,
  withoutDraft: Rec,
): Rec => ({
  ...withoutDraft,
  ...Object.fromEntries(
    Object.entries(draft.live).filter(([key]) => draft.changed.includes(key)),
  ),
});

// Records with the drafts chosen undone, each as it is live, and those the drafts add left out.
export const undoDrafts = <
  Rec extends Undoable & { id: string; draft?: { live: object } | undefined },
>(
  records: readonly Rec[],
  undone: (draft: NonNullable<Rec["draft"]>) => boolean,
): Rec[] =>
  withDraftsUndone(records, undone, (each) =>
    liveRecordsBy(each, withLiveFields),
  );

// A record's values of one sort, with those a draft changes put back as they are live.
export const withLiveValues = <Held>(
  held: Readonly<Record<string, Held>> | undefined,
  changed: readonly string[],
  live: Readonly<Record<string, Held>> | undefined,
): Record<string, Held> => ({
  ...Object.fromEntries(
    Object.entries(held ?? {}).filter(([key]) => !changed.includes(key)),
  ),
  ...live,
});

// Values held apart from a record, such as a person's coming ones, as they are live beside a draft
// changing some columns' values: a map the record held stays, even emptied, as its own values' maps do.
export const withLiveHeld = (
  held: HeldColumnValues | undefined,
  columns: readonly string[],
  live: HeldColumnValues | undefined,
): HeldColumnValues => ({
  links: {},
  ...held,
  // Object.fromEntries can't keep each map's own type, which the held values' maps have.
  ...(Object.fromEntries(
    (["values", ...columnValueMaps] as const).flatMap((map) => {
      /* eslint-disable security/detect-object-injection -- the map is one of the held values' own */
      const values = withLiveValues<unknown>(held?.[map], columns, live?.[map]);
      return Object.keys(values).length === 0 && held?.[map] === undefined
        ? []
        : [[map, values]];
      /* eslint-enable security/detect-object-injection */
    }),
  ) as Partial<HeldColumnValues>),
});

export function liveRecordsOf<Rec extends CellRecord>(
  records: readonly Rec[],
  detailKeys: readonly string[],
): Rec[] {
  return liveRecordsBy(records, (record, draft, rest) => {
    const columns = draft.changed.filter((key) => !detailKeys.includes(key));
    const liveValues = new Map(Object.entries(draft.live.values));
    const values = Object.fromEntries([
      ...Object.entries(record.values).filter(
        ([key]) => !columns.includes(key),
      ),
      ...columns.flatMap((key): [string, readonly string[]][] => {
        const live = liveValues.get(key) ?? [];
        return live.length === 0 ? [] : [[key, live]];
      }),
    ]);
    const details = Object.fromEntries(
      draft.changed
        .filter((key) => detailKeys.includes(key))
        // The key is one of the record's own details.
        // eslint-disable-next-line security/detect-object-injection
        .map((key) => [key, draft.live[key] ?? null]),
    );
    const held: SomeColumnValues = record;
    const drafted: SomeColumnValues = draft.live;
    // The record's own maps go, so one a draft empties isn't kept from before it.
    return {
      ...(withoutColumnValues(rest) as Rec),
      ...details,
      values,
      links: withLiveValues(record.links, columns, draft.live.links),
      ...columnValueMapsOf(
        optionalColumnValueMaps,
        <Name extends ColumnValueMap>(map: Name) => {
          /* eslint-disable security/detect-object-injection -- the map is one of the record's own */
          const live = withLiveValues<ColumnValue<Name>>(
            held[map],
            columns,
            drafted[map],
          );
          /* eslint-enable security/detect-object-injection */
          return Object.keys(live).length === 0 ? undefined : live;
        },
      ),
    };
  });
}

// The records the metrics count, as the Draft menu shows them, leaving out those drafted to be
// removed. While it shows drafts, they are counted too as published, without the user's own
// unpublished changes; as waiting, without rejected drafts as well; and live, by each column's live
// copy, which `liveOf` gives, so each figure tells what moves it. Live only counts them as the drafts
// will make them too, with and without the user's own unpublished changes. `besides` are the records
// the view would show that `shown` leaves out: with drafts applied, those drafted to be removed, and
// live only, every record as drafted; undefined where nothing is drafted.
export function countedRecords<
  Rec extends GridRecord,
  Col extends TableColumn<Rec>,
>(
  show: Show,
  shown: readonly Rec[],
  besides: readonly Rec[] | undefined,
  columns: readonly Col[],
  liveOf: (column: Col) => Col | undefined,
  liveRecords: (records: readonly Rec[]) => Rec[],
): CountedDrafts<Rec> {
  if (besides === undefined) return { rows: [...shown], besideLive: false };
  if (show === "live") {
    const asApplied = (records: readonly Rec[]) => ({
      rows: recordsAsShown("drafts", records, liveRecords),
      columns: [...columns],
    });
    return {
      rows: [...shown],
      toCome: {
        coming: asApplied(besides),
        published: asApplied(withPrivateUndone(besides, liveRecords)),
      },
      besideLive: false,
    };
  }
  const drafted = [...shown, ...besides];
  const published = withPrivateUndone(drafted, liveRecords);
  const waiting = withDraftsUndone(
    published,
    (draft) => draft.state === "rejected",
    liveRecords,
  );
  return {
    rows: keptWhenApplied(shown),
    drafted: {
      published: { rows: withoutRemovals(published), columns: [...columns] },
      waiting: { rows: withoutRemovals(waiting), columns: [...columns] },
    },
    live: {
      rows: liveRecords(drafted),
      columns: columns.flatMap((column) => liveOf(column) ?? []),
    },
    besideLive: besideLive(show),
  };
}

// The columns as they are live, without drafts: those only drafted to be added are left out, and
// each setting a draft changes has its live value back.
export function liveFields(fields: readonly Field[]): Field[] {
  return fields.flatMap((field): Field[] => {
    if (addedByDraft(field)) return [];
    const { draft, ...rest } = field;
    if (draft?.action !== "changed") return [rest];
    return [
      {
        ...rest,
        name: draft.live.name ?? rest.name,
        listId: draft.live.listId ?? rest.listId,
        visibility: draft.live.visibility ?? rest.visibility,
        multiple: draft.live.multiple ?? rest.multiple,
        required: draft.live.required ?? rest.required,
      },
    ];
  });
}

// The columns and their lists as a choice of the Draft menu shows them. Live only shows the live
// columns, with their lists as they are live. Drafts applied shows the columns as they will be once
// approved: a rejected draft, not on its way to approval, is taken back, and a column drafted to be
// removed is left out, as are the choices drafted away from their lists.
export function shownSchema(
  show: Show,
  fields: readonly Field[],
  lists: readonly List[],
): {
  fields: Field[];
  lists: List[];
} {
  const applied = show === "drafts";
  return {
    fields:
      show === "live"
        ? liveFields(fields)
        : applied
          ? fields.flatMap((field) => {
              if (field.draft?.state === "rejected") return liveFields([field]);
              return field.draft?.action === "deleted" ? [] : [field];
            })
          : [...fields],
    lists:
      show === "live"
        ? liveLists(lists)
        : applied
          ? draftedLists(lists)
          : [...lists],
  };
}

// The records as a choice of the Draft menu shows them: as they are live, as drafted, or as they
// will be once approved, where a rejected draft is taken back and those drafted to be removed are
// left out.
export function recordsAsShown<Rec extends GridRecord>(
  show: Show,
  records: readonly Rec[],
  liveRecords: (records: readonly Rec[]) => Rec[],
): Rec[] {
  if (show === "live") return liveRecords(records);
  if (besideLive(show)) return [...records];
  return keptWhenApplied(
    withDraftsUndone(
      records,
      (draft) => draft.state === "rejected",
      liveRecords,
    ),
  );
}

// The records left once drafts apply: none a draft removes, nor a waiting addition the user's
// private discard takes back.
export const keptWhenApplied = <Rec extends GridRecord>(
  records: readonly Rec[],
): Rec[] =>
  withoutRemovals(records).filter(({ draft }) => !takesBackAdding(draft));

// The records with the drafts chosen taken back, each as it is live, and those the drafts add left
// out. Made from every record, since a record's live form can depend on others, such as its live
// manager's end date.
export function withDraftsUndone<
  Rec extends { id: string; draft?: object | undefined },
>(
  records: readonly Rec[],
  undone: (draft: NonNullable<Rec["draft"]>) => boolean,
  liveRecords: (records: readonly Rec[]) => Rec[],
): Rec[] {
  const undoes = ({ draft }: Rec) => draft !== undefined && undone(draft);
  if (!records.some(undoes)) return [...records];
  const live = new Map(
    liveRecords(records).map((record) => [record.id, record]),
  );
  return records.flatMap((record) => {
    if (!undoes(record)) return [record];
    const taken = live.get(record.id);
    return taken === undefined ? [] : [taken];
  });
}

// A private change made to undo to the published draft it stands over: undoing a change whose live
// values are that draft's puts those back.
export const undoneToShared = <Draft extends object>(
  draft: Draft,
  shared: { changed: string[]; fields: object },
) => ({
  ...draft,
  action: "changed" as const,
  changed: shared.changed,
  live: shared.fields,
});

// The records as everyone else sees them: each the user changed privately put back as the published
// draft it stands over makes it, keeping that draft, or as it is live where it stands over none.
export function withPrivateUndone<Rec extends GridRecord>(
  records: readonly Rec[],
  liveRecords: (records: readonly Rec[]) => Rec[],
): Rec[] {
  const overShared = ({ draft }: Rec) =>
    draft?.unpublished === true && draft.shared !== undefined
      ? { draft, shared: draft.shared }
      : undefined;
  const asShared = records.map((record) => {
    const over = overShared(record);
    return over === undefined
      ? record
      : { ...record, draft: undoneToShared(over.draft, over.shared) };
  });
  const undone = new Map(
    withDraftsUndone(
      asShared,
      (draft) => draft.unpublished === true,
      liveRecords,
    ).map((record) => [record.id, record]),
  );
  return records.flatMap((record) => {
    const over = overShared(record);
    // Taking back an addition changes nothing of the record, so it is as the addition has it.
    const back = takesBackAdding(record.draft) ? record : undone.get(record.id);
    if (back === undefined) return [];
    if (over === undefined) return [back];
    const { shared } = over;
    // The shared draft, no longer the user's: what it does, its state, reason and who changed each
    // value; who made it last is still named as the private change's maker.
    const draft = {
      ...over.draft,
      action: shared.action,
      state: shared.state,
      changed: shared.changed,
      changedBy: shared.changedBy,
      reason: shared.reason,
      unpublished: undefined,
      takesBack: undefined,
      shared: undefined,
    };
    return [{ ...back, draft }];
  });
}

// The values a published draft gives a record, laid out as the draft's live ones are: each field it
// changes, and in each map of added columns' values, the columns it changes.
function draftValues(
  record: object,
  live: object,
  changed: readonly string[],
): Record<string, unknown> {
  const held = new Map<string, unknown>(Object.entries(record));
  return Object.fromEntries(
    Object.keys(live).map((key) => {
      const value = held.get(key);
      return [
        key,
        columnValueFields.has(key)
          ? Object.fromEntries(
              Object.entries(value ?? {}).filter(([column]) =>
                changed.includes(column),
              ),
            )
          : value,
      ];
    }),
  );
}

// The records with one changed, left out where the change gives none, such as a draft's discard
// taking away the record it added.
export const withRecordChanged = <Rec extends { id: string }>(
  records: readonly Rec[],
  id: string,
  change: (record: Rec) => Rec | undefined,
): Rec[] =>
  records.flatMap((record) => {
    if (record.id !== id) return [record];
    const next = change(record);
    return next === undefined ? [] : [next];
  });

// A record once the user discards its draft, shown at once as the server will answer: gone where the
// draft adds it privately over no published addition; as it is live where the draft is a private
// change over no published draft; with the published draft back where it is the user's taking back
// of that draft; and otherwise as it is live, or as a published draft adding it has it, under the
// user's private change taking back the published draft.
export function discardedRecord<
  Rec extends GridRecord & { draft?: { live: object } | undefined },
>(
  record: Rec,
  liveRecords: (records: readonly Rec[]) => Rec[],
): Rec | undefined {
  const { draft } = record;
  if (discardRemoves(draft)) return undefined;
  if (draft?.takesBack === true) {
    return withPrivateUndone([record], liveRecords)[0];
  }
  const [live] =
    draft?.action !== "created"
      ? liveRecords([record])
      : draft.unpublished === true
        ? withPrivateUndone([record], liveRecords)
        : [record];
  if (draft === undefined || live === undefined) return live;
  const shared =
    draft.unpublished === true
      ? draft.shared
      : {
          action: draft.action,
          state: draft.state,
          fields: draftValues(record, draft.live, draft.changed),
          changed: draft.changed,
          changedBy: draft.changedBy,
          reason: draft.reason,
        };
  if (shared === undefined) return live;
  return {
    ...live,
    draft: {
      ...draft,
      ...pendingDraft("changed", draft.live),
      // A record as it is live uses nothing a draft adds.
      ...("uses" in draft ? { uses: [] } : {}),
      changedBy: Object.fromEntries(draft.changed.map((key) => [key, null])),
      reason: undefined,
      needsOtherApprover: undefined,
      unpublished: true,
      takesBack: true,
      discardable: true,
      shared,
    },
  };
}

// What a record's draft changes itself: for a private change over a published draft, each change
// but those whose column takes its value from that draft, as its row rings them.
export function ownChangesOf<
  Rec extends GridRecord,
  Change extends { key: string },
>(
  changes: readonly Change[],
  columns: () => readonly { key: string; value: (record: Rec) => unknown }[],
  record: Rec,
  liveRecords: (records: readonly Rec[]) => Rec[],
): Change[] {
  const { draft } = record;
  if (draft?.unpublished !== true || draft.shared === undefined) {
    return [...changes];
  }
  return ownChanges(
    changes,
    columns(),
    record,
    withPrivateUndone([record], liveRecords)[0],
    liveRecords([record])[0],
  );
}

// The records as a view shows them, each keeping its own draft whatever the view, since a draft
// locks its record and marks what it changes, and the view decides how the marks show.
export const withOwnDrafts = <Rec extends { id: string; draft?: unknown }>(
  shown: readonly Rec[],
  records: readonly Rec[],
): Rec[] => {
  const drafts = new Map(records.map(({ id, draft }) => [id, draft]));
  return shown.map((record) => ({ ...record, draft: drafts.get(record.id) }));
};
