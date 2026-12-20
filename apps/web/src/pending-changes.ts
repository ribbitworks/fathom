// SPDX-License-Identifier: Apache-2.0

// A changed record's draft as it is shown until the server has saved it, so its mark shows at once.

import { togetherWith } from "@fathom/shared";
import { columnValueFields, noValues } from "./added-columns.ts";
import { pendingDraft } from "./drafts.ts";

interface ChangedDraft {
  action: string;
  state?: string | undefined;
  unpublished?: boolean | undefined;
  changed: readonly string[];
  live: object;
}

type Held = ReadonlyMap<string, unknown>;

const valuesOf = (of: object | undefined): Held =>
  new Map<string, unknown>(Object.entries(of ?? {}));

const isEmpty = (value: unknown): boolean =>
  value == null || value === "" || (Array.isArray(value) && value.length === 0);

const same = (one: unknown, other: unknown): boolean =>
  (isEmpty(one) && isEmpty(other)) ||
  JSON.stringify(one) === JSON.stringify(other);

// A value changed: by its field's name, or, in one of the record's maps, by its column.
interface Part {
  map: string | undefined;
  key: string;
  was: unknown;
  now: unknown;
}

// The values a change gives a record, as it held them and as it now does, with the fields that mean
// one thing with any of them. Undefined where the record doesn't hold a field the change names.
function partsOf(
  record: Held,
  changed: Held,
  change: Held,
  togetherWith: (field: string) => readonly string[],
): Part[] | undefined {
  const parts = new Map<string, Part>();
  for (const [name, now] of change) {
    if (now === undefined) continue;
    if (columnValueFields.has(name)) {
      const held = valuesOf(record.get(name) as object | undefined);
      for (const [key, value] of valuesOf(now as object)) {
        parts.set(key, { map: name, key, was: held.get(key), now: value });
      }
      continue;
    }
    if (!record.has(name)) return undefined;
    for (const key of togetherWith(name)) {
      parts.set(key, {
        map: undefined,
        key,
        was: record.get(key),
        now: changed.get(key),
      });
    }
  }
  return [...parts.values()];
}

// Gives a record, once changed, the draft the change makes, where the page can tell it: one the user
// has no draft of, or an unpublished one of their own. Any other waits for the server, such as one
// someone else drafted.
export function withPendingChange<
  Rec extends { draft?: ChangedDraft | undefined },
>(
  record: Rec,
  changed: Rec,
  change: object,
  // The groups of its kind's fields that each mean one thing together.
  together: readonly (readonly string[])[] = [],
  // The values of fields a draft names that the record holds in another shape, such as a manager's
  // identifier, by field.
  heldAs: (row: Rec) => Readonly<Record<string, unknown>> = () => ({}),
): Rec {
  const { draft } = record;
  const withOthers = togetherWith(together);
  const isOwn =
    draft?.action === "changed" &&
    draft.state === "waiting" &&
    draft.unpublished === true;
  const parts =
    draft === undefined || isOwn
      ? partsOf(
          valuesOf({ ...record, ...heldAs(record) }),
          valuesOf({ ...changed, ...heldAs(changed) }),
          valuesOf(change),
          withOthers,
        )
      : undefined;
  if (parts === undefined) return changed;
  const fields = new Set(draft?.changed);
  const live = new Map<string, unknown>([
    ...("values" in record ? Object.entries(noValues()) : []),
    ...valuesOf(draft?.live),
  ]);
  const liveIn = (map: string | undefined) =>
    map === undefined ? live : valuesOf(live.get(map) as object | undefined);
  const settled = parts.map((part) => ({
    ...part,
    live: fields.has(part.key) ? liveIn(part.map).get(part.key) : part.was,
  }));
  const differing = new Set(
    settled.filter((part) => !same(part.live, part.now)).map(({ key }) => key),
  );
  for (const part of settled) {
    const held = new Map(liveIn(part.map));
    const changes = withOthers(part.key).some((key) => differing.has(key));
    if (changes) {
      fields.add(part.key);
      const value =
        part.live === undefined && part.map === "values" ? [] : part.live;
      if (value !== undefined) held.set(part.key, value);
    } else {
      fields.delete(part.key);
      held.delete(part.key);
    }
    if (part.map === undefined) {
      live.clear();
      for (const [key, value] of held) live.set(key, value);
    } else live.set(part.map, Object.fromEntries(held));
  }
  const next: { draft?: unknown } = { ...changed };
  if (fields.size === 0) delete next.draft;
  else {
    next.draft = {
      ...pendingDraft("changed", {}),
      uses: [],
      ...draft,
      changed: [...fields],
      live: Object.fromEntries(live),
      unpublished: true,
      // A change made under a taking back changes values, so no longer takes the draft back.
      takesBack: undefined,
      saving: true,
    };
  }
  // The draft is of the record's own shape, laid out as the server's is.
  return next as Rec;
}
