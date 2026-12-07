// SPDX-License-Identifier: Apache-2.0

// How an open note, or a file's preview, is kept in a page's address, and how the signed-in pages
// give that address to the notes and previews they open.

import { createContext } from "react";
import { z } from "zod";

const separator = ".";

// A column's key is a word or an ID, never holding the separator; a record's ID may hold anything.
const columnKeyLength = 36;
const recordIdLength = 120;

const noteValue = z
  .string()
  .max(columnKeyLength + separator.length + recordIdLength)
  .optional()
  .catch(undefined);

const fileIdLength = 36;

const fileValue = z
  .string()
  .max(fileIdLength + separator.length + recordIdLength)
  .optional()
  .catch(undefined);

// The note open from a record's details, and the one open from a table's cell, each kept apart so
// neither closes the other; and a file's preview, which opens beside the details in a note's place.
export const noteSearch = z.object({
  note: noteValue,
  tableNote: noteValue,
  file: fileValue,
});

// The note's column, then its record by Fathom's own ID, so an address left naming another record's
// note opens nothing.
export const openNoteValue = (recordId: string, columnKey: string): string =>
  `${columnKey}${separator}${recordId}`;

export interface KeptNote {
  recordId: string;
  columnKey: string;
}

export function keptNote(address: string | undefined): KeptNote | undefined {
  if (address === undefined) return undefined;
  const at = address.indexOf(separator);
  if (at <= 0 || at === address.length - 1) return undefined;
  return {
    columnKey: address.slice(0, at),
    recordId: address.slice(at + separator.length),
  };
}

// The column of the note the address keeps open for the record shown, if it keeps one for it.
export const noteOpenFor = (
  address: string | undefined,
  shown: string | undefined,
): string | undefined => {
  const kept = keptNote(address);
  return kept !== undefined && kept.recordId === shown
    ? kept.columnKey
    : undefined;
};

// Whether the address names a note of a record other than the one shown, so it should be taken out.
export const noteLeftBehind = (
  address: string | undefined,
  shown: string | undefined,
): boolean => {
  const kept = keptNote(address);
  return kept !== undefined && shown !== undefined && kept.recordId !== shown;
};

// A file's preview is kept as a note is, by the file in place of the column, marked so no note's
// column is taken for it; the address shows it as its own, the file then its record.
const fileMark = "file:";

export const openFileValue = (recordId: string, fileId: string): string =>
  `${fileMark}${openNoteValue(recordId, fileId)}`;

// The file whose preview the address keeps open for the record shown, if it keeps one for it.
export const fileOpenFor = (
  address: string | undefined,
  shown: string | undefined,
): string | undefined => {
  const kept = noteOpenFor(address, shown);
  return kept?.startsWith(fileMark) === true
    ? kept.slice(fileMark.length)
    : undefined;
};

// What the address keeps beside the details, read from its search: a note, or else a preview.
export const besideAddress = ({
  note,
  file,
}: {
  note?: string | undefined;
  file?: string | undefined;
}): string | undefined =>
  note ?? (file === undefined ? undefined : `${fileMark}${file}`);

// The search that keeps what is given beside the details, taking out whichever it isn't.
export const besideSearch = (
  kept: string | undefined,
): { note: string | undefined; file: string | undefined } =>
  kept?.startsWith(fileMark) === true
    ? { note: undefined, file: kept.slice(fileMark.length) }
    : { note: kept, file: undefined };

// The note, or file's preview, the page's address keeps open, and how to keep another, or none,
// there.
export interface OpenNoteAddress {
  note: string | undefined;
  onNote: (note: string | undefined, replace: boolean) => void;
}

// Given by the signed-in pages; without it, as when a panel is drawn on its own, a note is kept in
// the page alone.
export const OpenNoteContext = createContext<OpenNoteAddress | undefined>(
  undefined,
);

// The same for a note opened from a table's cell.
export const TableNoteContext = createContext<OpenNoteAddress | undefined>(
  undefined,
);
