// SPDX-License-Identifier: Apache-2.0

// A private change's draft, and its record, as the published draft it stands over, for each kind's
// row as everyone else sees it, where a table works that row out itself, and for the Drafts page.

import { columnValueMaps, type List, type ReleaseStream } from "@fathom/shared";
import { overPublished } from "./draft-marks.ts";
import { sameValue } from "./drafts.ts";
import { withLiveValues } from "./live-records.ts";
import type { GridDraft } from "./record-table.ts";

// The published draft a private change stands over, as a read sends it beside the change, and who
// made it where the read names them. An order's draft says only that it reorders, so it is given no
// action.
interface PublishedOver {
  action?: NonNullable<GridDraft["shared"]>["action"] | undefined;
  state: GridDraft["state"];
  reason?: string | undefined;
  changedBy?: Record<string, string | null> | undefined;
  madeBy?: string | null | undefined;
  madeAs?: string | null | undefined;
  madeAt?: string | null | undefined;
  editors?: (string | null)[] | undefined;
  takesEffect?: Record<string, string> | undefined;
}

// A private change's draft as the published draft it stands over, no longer the user's: what that
// does, its state, reason, who changed each value and who made it.
export function asPublishedDraft<Draft extends object>(
  draft: Draft,
  {
    action,
    state,
    reason,
    changedBy,
    madeBy,
    madeAs,
    madeAt,
    editors,
    takesEffect,
  }: PublishedOver,
) {
  return {
    ...draft,
    ...(action === undefined ? {} : { action }),
    // The days of the published draft's own changes, not the private one's.
    takesEffect,
    state,
    reason,
    changedBy,
    ...(madeBy === undefined ? {} : { madeBy, madeAs, madeAt, editors }),
    unpublished: undefined,
    takesBack: undefined,
    shared: undefined,
  };
}

type Valued = Record<string, unknown>;

// A draft as a read sends it, with the published draft a user's private change stands over, of any
// kind whose live values are in the record's own shape: all but an allocation's and an order's.
interface RecordDraft {
  action: "created" | "changed" | "deleted";
  changed: string[];
  live: object;
  unpublished?: boolean | undefined;
  shared?:
    | (PublishedOver & {
        action: "created" | "changed" | "deleted";
        fields: object;
        changed: string[];
      })
    | undefined;
}

// The maps a record holds its columns' values in, beside its own fields.
const valueMaps = ["values", ...columnValueMaps] as const;

const isValued = (value: unknown): value is Valued =>
  typeof value === "object" && value !== null && !Array.isArray(value);

// A record's values with others put in for the fields given: its own fields, and its columns' values
// in whichever map holds them, so a column the others leave out of every map is left empty.
function withValues(
  record: Valued,
  fields: Valued,
  changed: readonly string[],
): Valued {
  const maps = valueMaps.flatMap((map): [string, Valued][] => {
    /* eslint-disable security/detect-object-injection -- the map is one of a record's own */
    const held = record[map];
    const given = fields[map];
    return isValued(held) || isValued(given)
      ? [
          [
            map,
            withLiveValues<unknown>(
              isValued(held) ? held : undefined,
              changed,
              isValued(given) ? given : undefined,
            ),
          ],
        ]
      : [];
    /* eslint-enable security/detect-object-injection */
  });
  return { ...record, ...fields, ...Object.fromEntries(maps) };
}

// A field's value, by its key: a record's own field, or a column's value in whichever map holds it.
function valueAt(values: Valued, key: string): unknown {
  if (Object.hasOwn(values, key)) {
    // The key is checked to be the record's own.
    // eslint-disable-next-line security/detect-object-injection
    return values[key];
  }
  for (const map of valueMaps) {
    // eslint-disable-next-line security/detect-object-injection
    const held = values[map];
    // eslint-disable-next-line security/detect-object-injection
    if (isValued(held) && Object.hasOwn(held, key)) return held[key];
  }
  return undefined;
}

// Whether a value is empty, as a column left out of every map is.
const isEmpty = (value: unknown) =>
  value === undefined ||
  value === null ||
  value === "" ||
  (Array.isArray(value) && value.length === 0);

const sameOrEmpty = (one: unknown, other: unknown) =>
  (isEmpty(one) && isEmpty(other)) || sameValue(one, other);

// A private change's live values, with those of the fields the published draft under it changes that
// the change puts back as they are live, which the read leaves to the record: its own fields, and its
// columns' values in whichever map holds them.
export function liveUnderShared(
  draft: {
    changed: readonly string[];
    live?: object | undefined;
    shared?: { changed: readonly string[] } | undefined;
  },
  record: object,
): Valued {
  const live = (draft.live ?? {}) as Valued;
  const fields = record as Valued;
  const kept = (draft.shared?.changed ?? []).filter(
    (key) => !draft.changed.includes(key),
  );
  if (kept.length === 0) return live;
  const own = kept.flatMap((key) =>
    Object.hasOwn(fields, key) && !valueMaps.some((map) => map === key)
      ? // The key is checked to be the record's own.
        // eslint-disable-next-line security/detect-object-injection
        [[key, fields[key]] as const]
      : [],
  );
  const maps = valueMaps.flatMap((map) => {
    /* eslint-disable security/detect-object-injection -- the map is one of a record's own */
    const held = fields[map];
    const given = live[map];
    /* eslint-enable security/detect-object-injection */
    if (!isValued(held)) return [];
    const put = Object.entries(held).filter(([key]) => kept.includes(key));
    return put.length === 0
      ? []
      : [
          [
            map,
            { ...Object.fromEntries(put), ...(isValued(given) ? given : {}) },
          ] as const,
        ];
  });
  return { ...Object.fromEntries(own), ...live, ...Object.fromEntries(maps) };
}

// A record as everyone else sees it: as the published draft under the user's private change makes
// it, with that draft, changing only what differs from live; as it is live under a private change
// over none; or as it is. The read names the fields the private change holds, the published draft's
// values among them, and a field the change puts back as it is live has no live value sent, so the
// record gives it.
export function asShared<Rec extends { draft?: RecordDraft | undefined }>(
  record: Rec,
): Rec {
  const { draft } = record;
  if (draft?.unpublished !== true) return record;
  const values = record as unknown as Valued;
  const live = draft.live as Valued;
  const { shared } = draft;
  if (shared === undefined) {
    return {
      ...(draft.action === "changed"
        ? withValues(values, live, draft.changed)
        : values),
      draft: undefined,
    } as unknown as Rec;
  }
  const liveOf = (key: string) =>
    draft.changed.includes(key) ? valueAt(live, key) : valueAt(values, key);
  const fields = shared.fields as Valued;
  const changed =
    shared.action === "changed"
      ? shared.changed.filter(
          (key) => !sameOrEmpty(valueAt(fields, key), liveOf(key)),
        )
      : shared.changed;
  return {
    ...withValues(values, fields, shared.changed),
    draft: {
      ...asPublishedDraft(draft, shared),
      changed,
      live: liveUnderShared(draft, record),
    },
  } as unknown as Rec;
}

// A list's order of choices as everyone else sees it: the published order under the user's private
// one, with its draft, or the live order under a private one over none.
function orderAsShared(list: List): Pick<List, "choices" | "orderDraft"> {
  const { orderDraft, choices } = list;
  if (orderDraft?.unpublished !== true) return { choices, orderDraft };
  const order = orderDraft.shared?.fields ?? orderDraft.live;
  const at = new Map(order.map((id, index) => [id, index]));
  const place = (id: string) => at.get(id) ?? at.size;
  const sorted = [...choices].sort((a, b) => place(a.id) - place(b.id));
  if (orderDraft.shared === undefined) {
    return { choices: sorted, orderDraft: undefined };
  }
  return {
    choices: sorted,
    orderDraft: asPublishedDraft(orderDraft, {
      ...orderDraft.shared,
      action: undefined,
    }),
  };
}

// A list as everyone else sees it, with its choices and their order.
export const listAsShared = (list: List): List => ({
  ...asShared(list),
  ...orderAsShared({ ...list, choices: list.choices.map(asShared) }),
});

// A list as everyone else sees it, with each choice the user changed privately over a published
// draft, as that draft makes it; none where the user changed none so.
export function choicesAsShared(
  list: List,
):
  | { list: List; choices: ReadonlyMap<string, List["choices"][number]> }
  | undefined {
  const over = new Set(
    list.choices.flatMap(({ id, draft }) => (overPublished(draft) ? [id] : [])),
  );
  if (over.size === 0) return undefined;
  const shared = listAsShared(list);
  return {
    list: shared,
    choices: new Map(
      shared.choices.flatMap((choice) =>
        over.has(choice.id) ? [[choice.id, choice] as const] : [],
      ),
    ),
  };
}

// A schedule as everyone else sees it, with its cycle patterns and releases, and the cycles those
// patterns make.
export const streamAsShared = (stream: ReleaseStream): ReleaseStream => ({
  ...asShared(stream),
  cycles: stream.publishedCycles ?? stream.cycles,
  patterns: stream.patterns.map(asShared),
  releases: stream.releases.map(asShared),
});

// The schedules of the IDs given, as everyone else sees them.
export const streamsAsShared = (
  streams: readonly ReleaseStream[],
  ids: readonly string[],
): ReleaseStream[] =>
  streams.filter(({ id }) => ids.includes(id)).map(streamAsShared);
