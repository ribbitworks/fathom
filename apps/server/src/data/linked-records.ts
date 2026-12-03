// SPDX-License-Identifier: Apache-2.0

// The records link columns link to: refusing a record asked for that its table doesn't hold, and the
// removal of a record a value still links to. Part of the data access layer.

import {
  drafts,
  features,
  fields,
  fieldValues,
  people,
  type Reader,
} from "@fathom/db";
import { type LinkedTable, linkedTableSchema } from "@fathom/shared";
import { and, eq, inArray, isNull, notInArray, or } from "drizzle-orm";
import { type Actor, storedTier } from "../access.ts";
import { BadRequestError, ConflictError } from "../errors.ts";
import {
  linkedPeopleOf,
  linkedValueColumns,
  seesColumn,
} from "./column-types.ts";
import type { Recorded } from "./draft-records.ts";
import { linksSaved, losesHidden } from "./linked-people.ts";
import { type HiddenReader, hiddenPeople } from "./listed-people.ts";
import { type ColumnInfo, valueField } from "./values.ts";

// Each table a column links to, with the values table's column its records hold values in.
const linkedTables = {
  people: { table: people, id: people.id, owns: fieldValues.personId },
  features: { table: features, id: features.id, owns: fieldValues.featureId },
} as const satisfies Record<LinkedTable, object>;

// The records of a linked table among those given that still exist.
export async function existingAmong(
  reader: Reader,
  tableName: LinkedTable,
  ids: readonly string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  // The table is one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  const { table, id } = linkedTables[tableName];
  const rows = await reader
    .select({ id })
    .from(table)
    .where(inArray(id, [...new Set(ids)]));
  return new Set(rows.map((row) => row.id));
}

type RequestedLinks = Readonly<Record<string, string[] | null>>;

// Refuses records asked for in link columns that their tables don't hold, such as one removed since
// the page was read, reading each table once. Someone the editor isn't told of is refused at the same
// point as someone who doesn't exist, so neither the words nor their order tells the two apart.
async function refuseUnknownRecords(
  reader: Reader,
  columns: readonly ColumnInfo[],
  requested: RequestedLinks,
  unseen: (columnId: string, id: string) => boolean,
): Promise<void> {
  const asked = Object.entries(requested).flatMap(([columnId, ids]) => {
    const column = columns.find(({ id }) => id === columnId);
    const table = linkedTableSchema.safeParse(column?.linkedTable);
    return column === undefined || !table.success || ids === null
      ? []
      : [{ column, table: table.data, ids }];
  });
  for (const tableName of linkedTableSchema.options) {
    const there = await existingAmong(
      reader,
      tableName,
      asked
        .filter(({ table }) => table === tableName)
        .flatMap((one) => one.ids),
    );
    const unknown = asked.find(
      (one) =>
        one.table === tableName &&
        one.ids.some(
          (linked) => !there.has(linked) || unseen(one.column.id, linked),
        ),
    );
    if (unknown !== undefined) {
      throw new BadRequestError(
        `${unknown.column.name} links to a record that no longer exists`,
      );
    }
  }
}

// The people requests ask to link to, so who of them is hidden is read once for them all.
export const peopleAsked = (
  columns: readonly ColumnInfo[],
  requests: readonly { linked?: RequestedLinks | undefined }[],
): string[] => {
  const toPeople = new Set(
    columns.flatMap(({ id, linkedTable }) =>
      linkedTable === "people" ? [id] : [],
    ),
  );
  return requests.flatMap(({ linked }) =>
    Object.entries(linked ?? {}).flatMap(([columnId, ids]) =>
      toPeople.has(columnId) ? (ids ?? []) : [],
    ),
  );
};

// What a save's links are checked against: who is hidden from the editor, and, for a change, the
// record as the editor's drafts make it and as it is live.
export interface LinksBefore {
  hidden: HiddenReader;
  // Who the editor can't link anew, where that is more than those hidden, as on the plan, which shows
  // someone who has left only where it already names them.
  untold?: ReadonlySet<string> | undefined;
  current?: Recorded | undefined;
  record?: { kind: string; id: string; live: Recorded | undefined } | undefined;
}

const linksIn = (version: Recorded | undefined, field: string): string[] =>
  linkedPeopleOf(new Map(Object.entries(version ?? {})).get(field));

// A field's links beneath the editor's own change: as the published draft has them, where it changes
// them, then as they are live.
async function linksBeneath(
  reader: Reader,
  { kind, id, live }: NonNullable<LinksBefore["record"]>,
  field: string,
): Promise<string[][]> {
  const [published] = await reader
    .select({ fields: drafts.fields })
    .from(drafts)
    .where(and(eq(drafts.recordType, kind), eq(drafts.recordId, id)));
  return [
    ...(Object.hasOwn(published?.fields ?? {}, field)
      ? [linksIn(published?.fields, field)]
      : []),
    linksIn(live, field),
  ];
}

// Refuses, in the words given, putting back values that would take away a link to someone the undoer
// can't see, made since, such as by publishing alongside another user's change.
export async function refuseLosingHidden(
  reader: Reader,
  undoer: Actor,
  undone: readonly { now: Recorded; old: ReadonlyMap<string, unknown> }[],
  today: string,
  refusal: string,
): Promise<void> {
  const values = undone.flatMap(({ now, old }) => {
    const held = new Map(Object.entries(now));
    return [...old].map(([field, was]) => ({ was, is: held.get(field) }));
  });
  const hidden = await hiddenPeople(
    reader,
    undoer,
    values.flatMap(({ is }) => linkedPeopleOf(is)),
    "people",
    today,
  );
  if (values.some(({ was, is }) => losesHidden(was, is, hidden))) {
    throw new ConflictError(refusal);
  }
}

// The links asked for in each column, with the people the editor doesn't see kept where they were,
// refusing one they don't see anywhere else as one who doesn't exist.
export async function linksAsked(
  reader: Reader,
  columns: readonly ColumnInfo[],
  requested: RequestedLinks,
  { hidden, untold, current, record }: LinksBefore,
): Promise<RequestedLinks> {
  if (!hidden.hides) {
    await refuseUnknownRecords(reader, columns, requested, () => false);
    return requested;
  }
  const toPeople = columns.flatMap((column) => {
    const ids = new Map(Object.entries(requested)).get(column.id);
    return column.linkedTable !== "people" || ids === undefined
      ? []
      : [
          {
            column,
            ids: ids ?? [],
            before: linksIn(current, valueField(column.id)),
          },
        ];
  });
  const unseen = await hidden.among(
    toPeople.flatMap(({ ids, before }) => [...ids, ...before]),
  );
  await refuseUnknownRecords(
    reader,
    columns,
    requested,
    (columnId, id) =>
      (untold ?? unseen).has(id) &&
      !linksIn(current, valueField(columnId)).includes(id),
  );
  const saved: [string, string[]][] = [];
  for (const { column, ids, before } of toPeople) {
    const clears =
      ids.length === 0 && before.some((linked) => !unseen.has(linked));
    const beneath =
      clears && !column.multiple && record !== undefined
        ? await linksBeneath(reader, record, valueField(column.id))
        : [];
    // Refused as it would be with nobody hidden there, so the answer doesn't tell of them.
    if (clears && column.required) {
      throw new BadRequestError(`${column.name} must be filled in`);
    }
    const links = linksSaved(
      ids,
      [before, ...beneath],
      await hidden.among(beneath.flat()),
      column.multiple,
    );
    // Someone removed since can't be linked again, so isn't kept.
    const kept = links.filter((id) => !ids.includes(id));
    const there = await existingAmong(reader, "people", kept);
    saved.push([
      column.id,
      links.filter((id) => ids.includes(id) || there.has(id)),
    ]);
  }
  return { ...requested, ...Object.fromEntries(saved) };
}

// Said of a record still linked to from a column the approver can't see, which isn't named.
const linkedFromUnseen = "A column this role can't see still links to this";

// Refuses removing records of a table while a value links to one, as a choice in use can't be
// removed, unless the record holding the value is removed with them. The column is named only to an
// approver who sees it, by the shared rule.
export async function refuseLinkedRemovals(
  reader: Reader,
  tableName: LinkedTable,
  removed: readonly string[],
  approver: Actor,
): Promise<void> {
  if (removed.length === 0) return;
  // The table is one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  const { owns } = linkedTables[tableName];
  // eslint-disable-next-line security/detect-object-injection
  const linked = fieldValues[linkedValueColumns[tableName]];
  const [inUse] = await reader
    .select({
      column: fields.name,
      tableName: fields.tableName,
      visibility: fields.visibility,
      linkedTable: fields.linkedTable,
    })
    .from(fieldValues)
    .innerJoin(fields, eq(fields.id, fieldValues.fieldId))
    .where(
      and(
        inArray(linked, [...removed]),
        or(isNull(owns), notInArray(owns, [...removed])),
      ),
    )
    .limit(1);
  if (inUse !== undefined) {
    throw new ConflictError(
      seesColumn(approver.permissions, {
        ...inUse,
        tier: storedTier(inUse.visibility),
      })
        ? `This is linked from ${inUse.column}; remove that link first`
        : linkedFromUnseen,
    );
  }
}
