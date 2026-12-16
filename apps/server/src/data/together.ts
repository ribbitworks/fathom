// SPDX-License-Identifier: Apache-2.0

// What goes together in each kind of record, so is one choice wherever a draft is kept, held, asked
// about, given back or undone. Part of the data access layer.

import { fieldOfValue, valueField } from "@fathom/db";
import { changedTogether, togetherWith } from "@fathom/shared";
import { detailOfField, valueDayField } from "./dated-fields.ts";

// The fields a draft holds that mean one thing with the field given, itself included.
export type Together = (field: string) => readonly string[];

const groupsOf = new Map<string, readonly (readonly string[])[]>(
  Object.entries(changedTogether),
);

// Every column of People is taken as one that changes over time, since one may come to.
export function togetherIn(recordType: string): Together {
  const together = togetherWith(groupsOf.get(recordType) ?? []);
  if (recordType !== "person") return together;
  return (field) => {
    const columnId = fieldOfValue(detailOfField(field));
    return columnId === null
      ? together(field)
      : [valueField(columnId), valueDayField(columnId)];
  };
}

// The fields given with every other each goes with.
export const wholeChoices = (
  together: Together,
  fields: Iterable<string>,
): Set<string> => new Set([...fields].flatMap(together));
