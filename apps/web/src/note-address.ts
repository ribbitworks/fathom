// SPDX-License-Identifier: Apache-2.0

// How an open note, a file's preview, or a record's discussion, is kept in a page's address, and how
// the signed-in pages give that address to the notes, previews and discussions they open.

import { discussedKindSchema } from "@fathom/shared";
import {
  type Context,
  createContext,
  useContext,
  useEffect,
  useState,
} from "react";
import { z } from "zod";
import type { Subject } from "./discussions.ts";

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
// neither closes the other; a file's preview, which opens beside the details in a note's place; and
// the record's discussion, stacked under them, with a message in it named by a link, which goes as
// another discussion opens.
export const noteSearch = z.object({
  note: noteValue,
  tableNote: noteValue,
  file: fileValue,
  discussion: noteValue,
  at: z.uuid().optional().catch(undefined),
});

export type KeptBeside = z.infer<typeof noteSearch>;

// A page's search parted into what it keeps beside the details, which a page keeps as its view
// changes, and the rest.
export function splitBeside<Search extends KeptBeside>({
  note,
  tableNote,
  file,
  discussion,
  at,
  ...rest
}: Search) {
  return { beside: { note, tableNote, file, discussion, at }, rest };
}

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
  // A message in the discussion open, which a link named.
  at?: string | undefined;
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

// A discussion is kept as a note is, by its record's kind in the column's place, so the page knows
// which kind's discussion to open.
export const openDiscussionValue = ({ kind, id }: Subject): string =>
  openNoteValue(id, kind);

export function keptDiscussion(
  address: string | undefined,
): Subject | undefined {
  const kept = keptNote(address);
  const kind = discussedKindSchema.safeParse(kept?.columnKey);
  return kept === undefined || !kind.success
    ? undefined
    : { kind: kind.data, id: kept.recordId };
}

// The same for a record's discussion.
export const OpenDiscussionContext = createContext<OpenNoteAddress | undefined>(
  undefined,
);

// The address a note, or a discussion, is kept in: the page's, which the context gives, or else the
// page's own. An address left naming one no longer shown is taken out once the page is drawn.
export function useKeptAddress(context: Context<OpenNoteAddress | undefined>) {
  const given = useContext(context);
  const [own, setOwn] = useState<string>();
  const address: OpenNoteAddress = given ?? { note: own, onNote: setOwn };
  const [leftBehind, setLeftBehind] = useState<string>();
  if (leftBehind !== undefined && leftBehind !== address.note) {
    setLeftBehind(undefined);
  }
  const leave = (kept: string | undefined) => {
    if (kept !== undefined && kept === address.note && kept !== leftBehind) {
      setLeftBehind(kept);
    }
  };
  const { onNote } = address;
  useEffect(() => {
    if (leftBehind !== undefined) onNote(undefined, true);
  }, [leftBehind, onNote]);
  return { address, leave };
}

// A note's column, its label naming whose note it is too, as the title of the note's panel.
export const labelledFor = <NoteColumn extends { label: string }>(
  column: NoteColumn,
  name: string,
): NoteColumn => ({ ...column, label: `${column.label} for ${name}` });
