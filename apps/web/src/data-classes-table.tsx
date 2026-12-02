// SPDX-License-Identifier: Apache-2.0

// The Data classes page's table, on the shared table: a row for each built-in detail, People's
// added column and list, with its kind, its class and what it is about, and what Change class…
// in each row's menu offers.

import {
  type ClassifiedField,
  classifiedFieldNames,
  classifiedFieldSchema,
  columnClass,
  type DataClasses,
  type Field,
  type LinkedRecord,
  type List,
  type Permission,
  type RecordKeyOf,
  shownIn,
  type Tier,
  whyNoMove,
} from "@fathom/shared";
import { List as Lines } from "@mantine/core";
import { z } from "zod";
import { classColumn, ownValueColumn, wordsColumn } from "./grid-columns.tsx";
import { listUseWords } from "./lists.ts";
import { heldWords } from "./draft-details.tsx";
import { placeKey } from "./draft-places.ts";
import { liveTableParts } from "./live-table.ts";
import {
  type Column,
  generalExport,
  type GridRecord,
  readOnlyTableParts,
  type RecordTable,
  type RowGrouping,
} from "./record-table.ts";
import { rowHeldNoteId } from "./row-menus.tsx";

// The kinds in the table's order.
const classedKindSchema = z.enum(["detail", "column", "list"]);

export type ClassedKind = z.infer<typeof classedKindSchema>;

// What a row holds the class of, which changing its class sends.
export type ClassedItem =
  | { kind: "detail"; field: ClassifiedField }
  | { kind: "column"; field: Field }
  | { kind: "list"; list: List };

export interface ClassRow extends GridRecord {
  draft?: undefined;
  name: string;
  kind: ClassedKind;
  visibility: Tier;
  about: string;
  // What About names, one to a line in the row's details, where it names several things.
  uses: string[] | undefined;
  item: ClassedItem;
  // False for a column taking its list's class, which changes with the list's.
  hasOwnClass: boolean;
}

// Each kind as named in its cells, and as several in its heading.
const kindNames: Record<ClassedKind, { one: string; several: string }> = {
  detail: { one: "Built-in detail", several: "Built-in details" },
  column: { one: "Column", several: "Columns" },
  list: { one: "List", several: "Lists" },
};

const kindOrder: readonly string[] = classedKindSchema.options;

// A kind's place in the table's order, from the kind a row or the Kind column's filter holds.
const rankOf = (kind: string) => kindOrder.indexOf(kind);

const byName = new Intl.Collator(undefined, { sensitivity: "base" });

// Lists and columns as they are approved, leaving out those only drafted to be added, whose class
// is given in their dialog, and those drafted to be removed.
const approved = <Item extends Pick<List | Field, "draft">>(
  items: readonly Item[],
) =>
  items.filter(
    ({ draft }) => draft?.action !== "created" && draft?.action !== "deleted",
  );

function detailRow(field: ClassifiedField, dataClasses: DataClasses): ClassRow {
  const uses = shownIn(field);
  return {
    id: field,
    // The field is always one of the fixed fields.
    // eslint-disable-next-line security/detect-object-injection
    name: classifiedFieldNames[field],
    kind: "detail",
    // eslint-disable-next-line security/detect-object-injection
    visibility: dataClasses[field],
    about: `These need it: ${uses.join(", ")}.`,
    uses,
    item: { kind: "detail", field },
    hasOwnClass: true,
  };
}

// A column's row, or none for a column whose list isn't known, whose class isn't known either.
function columnRows(field: Field, lists: readonly List[]): ClassRow[] {
  const list = lists.find(({ id }) => id === field.listId);
  const visibility = columnClass(field, list);
  if (visibility === undefined) return [];
  return [
    {
      id: field.id,
      name: field.name,
      kind: "column",
      visibility,
      about:
        list === undefined
          ? "People shows it."
          : `People shows it. It takes its list's class, ${list.name}.`,
      uses: undefined,
      item: { kind: "column", field },
      hasOwnClass: field.visibility !== null,
      heldBy: field.heldBy,
    },
  ];
}

function listRow(list: List): ClassRow {
  const uses = (list.usedBy ?? []).map(listUseWords);
  return {
    id: list.id,
    name: list.name,
    kind: "list",
    visibility: list.visibility,
    about: uses.join(", "),
    uses,
    item: { kind: "list", list },
    hasOwnClass: true,
    heldBy: list.heldBy,
  };
}

// Every row, by kind, then by name: the built-in details, People's added columns, each taking its
// list's class where it has one, and the lists, for a role that reads them.
export function classRows({
  dataClasses,
  fields,
  lists,
  listsShown,
}: {
  dataClasses: DataClasses;
  fields: readonly Field[];
  lists: readonly List[];
  listsShown: boolean;
}): ClassRow[] {
  return [
    ...classifiedFieldSchema.options.map((field) =>
      detailRow(field, dataClasses),
    ),
    ...approved(fields).flatMap((field) => columnRows(field, lists)),
    ...(listsShown ? approved(lists).map(listRow) : []),
  ].sort(
    (one, other) =>
      rankOf(one.kind) - rankOf(other.kind) ||
      byName.compare(one.name, other.name),
  );
}

// What About names, one to a line, in a row's details.
function UseLines({ uses }: { uses: readonly string[] }) {
  return (
    <Lines listStyleType="none">
      {uses.map((use) => (
        <Lines.Item key={use}>{use}</Lines.Item>
      ))}
    </Lines>
  );
}

export const classColumnOrder = ["name", "kind", "visibility", "about"];

// The table's columns, which a row's details list too, given the rows, whose kinds and classes
// their filters offer.
export function classColumns(
  records: readonly ClassRow[],
): Column<ClassRow, never>[] {
  return [
    ownValueColumn("name", "Name", "text", { required: true }),
    wordsColumn<ClassRow, never>("kind", "Kind", records, {
      required: true,
      named: (_kind, row) => kindNames[row.kind].one,
      order: (one, other) => rankOf(one) - rankOf(other),
    }),
    classColumn<ClassRow, never>(records),
    {
      ...ownValueColumn<ClassRow, never>("about", "About", "text", {
        readOnly: true,
      }),
      details: (row) =>
        row.uses === undefined || row.uses.length === 0 ? undefined : (
          <UseLines uses={row.uses} />
        ),
    },
  ];
}

const groupings: RowGrouping<ClassRow>[] = [
  {
    key: "kind",
    label: "Kind",
    holds: "list",
    of: ({ kind }) => [
      // The kind is always one of the fixed kinds.
      // eslint-disable-next-line security/detect-object-injection
      { key: kind, label: kindNames[kind].several, rank: rankOf(kind) },
    ],
  },
];

// The record a column's or list's row stands for, which its key and link name; a built-in detail
// has none.
export function classPlaceOf({ item }: ClassRow): LinkedRecord | undefined {
  switch (item.kind) {
    case "detail":
      return undefined;
    case "column":
      return {
        kind: "column",
        keyNumber: item.field.keyNumber,
        table: "people",
      };
    case "list":
      return { kind: "list", keyNumber: item.list.keyNumber };
  }
}

const classKeyOf = (row: ClassRow): RecordKeyOf | undefined => {
  const place = classPlaceOf(row);
  return place && placeKey(place);
};

// The table of data classes, read only: a class changes in its dialog, which a row's menu opens.
export function dataClassesTable({
  onOpen,
  menuItems,
}: {
  onOpen: (id: string) => void;
  menuItems: NonNullable<RecordTable<ClassRow, never, undefined>["menuItems"]>;
}): RecordTable<ClassRow, never, undefined> {
  return {
    ...readOnlyTableParts,
    ...liveTableParts,
    label: "Data classes",
    exported: generalExport,
    one: "item",
    noun: "items",
    nameOf: (row) => row.name,
    nameColumn: "name",
    columnsFor: (_fields, _lists, _order, records) => classColumns(records),
    groupings,
    showDetails: (row) => {
      onOpen(row.id);
    },
    menuItems,
    heldTurnsOffItems: true,
    keyOf: classKeyOf,
  };
}

// What a row's menu offers of its own: Change class…, turned off, with why, for a class the role
// can't see, or while someone else is changing the item; or nothing, for a column taking its list's
// class. In a row's menu, the line at its top saying who is changing it is the reason; a panel's
// menu has no such line, so the item gives it itself.
export function changeClassOffer(
  row: ClassRow,
  permissions: readonly Permission[],
  inRowMenu: boolean,
): { reason: string | undefined; describedBy: string | undefined } | undefined {
  if (!row.hasOwnClass) return undefined;
  const refusal = whyNoMove(permissions, row.visibility, row.visibility);
  if (refusal !== undefined || row.heldBy === undefined) {
    return { reason: refusal, describedBy: undefined };
  }
  return inRowMenu
    ? { reason: undefined, describedBy: rowHeldNoteId(row.id) }
    : { reason: heldWords(row.heldBy), describedBy: undefined };
}
