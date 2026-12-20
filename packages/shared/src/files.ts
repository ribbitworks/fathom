// SPDX-License-Identifier: Apache-2.0

// The rules for files a Files column holds: their limits, the types allowed, how a file's first bytes
// must match its type, how a name is tidied, and the words an upload is refused with.

import { z } from "zod";
import type { FilesChange } from "./changes.ts";
import { plainTextOf } from "./text.ts";

export const fileLimits = {
  // The largest file, in bytes: 10 MB.
  bytes: 10_485_760,
  // The most files one cell holds.
  perCell: 10,
  nameLength: 200,
  // The size of each stored piece of a file.
  partBytes: 262_144,
  // The room every file shares unless whoever runs Fathom sets another, in gigabytes.
  storageGigabytes: 5,
  // What one user may upload in a day, and how many uploads and downloads they may have under way.
  bytesPerDay: 524_288_000,
  filesPerDay: 500,
  atOnce: 10,
} as const;

export const bytesInMegabyte = 1_048_576;

export const bytesInGigabyte = 1024 * bytesInMegabyte;

// An amount of bytes in whole MB, as Fathom names sizes.
export const inMegabytes = (bytes: number): string =>
  `${String(Math.round(bytes / bytesInMegabyte))} MB`;

// The byte no text Fathom takes holds.
const nullByte = 0;

// The first bytes each type must start with, at an offset where the format puts them.
interface Signature {
  at: number;
  bytes: readonly number[];
}

const ascii = (text: string): number[] =>
  Array.from(new TextEncoder().encode(text));

const zip: Signature[] = [{ at: 0, bytes: [0x50, 0x4b, 0x03, 0x04] }];

// Each type a file may be, with the endings that name it and what its first bytes must hold. Text
// types have no signature: they may be in any encoding, but never hold a null byte.
export const fileTypes = {
  png: {
    endings: ["png"],
    signature: [
      { at: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
    ],
  },
  jpeg: {
    endings: ["jpg", "jpeg"],
    signature: [{ at: 0, bytes: [0xff, 0xd8, 0xff] }],
  },
  gif: { endings: ["gif"], signature: [{ at: 0, bytes: ascii("GIF8") }] },
  webp: {
    endings: ["webp"],
    signature: [
      { at: 0, bytes: ascii("RIFF") },
      { at: 8, bytes: ascii("WEBP") },
    ],
  },
  pdf: { endings: ["pdf"], signature: [{ at: 0, bytes: ascii("%PDF-") }] },
  txt: { endings: ["txt"], signature: undefined },
  md: { endings: ["md"], signature: undefined },
  csv: { endings: ["csv"], signature: undefined },
  // Office files are zip files, which is all their first bytes say.
  docx: { endings: ["docx"], signature: zip },
  xlsx: { endings: ["xlsx"], signature: zip },
  pptx: { endings: ["pptx"], signature: zip },
} as const satisfies Record<
  string,
  { endings: readonly string[]; signature: readonly Signature[] | undefined }
>;

export type FileType = keyof typeof fileTypes;

const typeEntries = Object.entries(fileTypes) as [
  FileType,
  (typeof fileTypes)[FileType],
][];

// The types the browser draws as pictures: sent as images, and previewed beside a record's details.
export const imageTypes: ReadonlySet<FileType> = new Set([
  "png",
  "jpeg",
  "gif",
  "webp",
]);

// The types previewed beside a record's details: images, and PDFs, which Fathom draws in the page.
export const previewTypes: ReadonlySet<FileType> = new Set([
  ...imageTypes,
  "pdf",
]);

// A file as a value names it: what a cell shows of it, which never changes once it is uploaded.
export const fileRefSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(fileLimits.nameLength),
  type: z.enum(typeEntries.map(([type]) => type) as [FileType, ...FileType[]]),
  size: z.number().int().min(1).max(fileLimits.bytes),
});

export type FileRef = z.infer<typeof fileRefSchema>;

// The kinds of record whose values may hold files, as a download's address names them: "row" is a
// private page's.
export const fileRecordKinds = [
  "person",
  "hire",
  "feature",
  "activity",
  "project",
  "proposal",
  "customer",
  "milestone",
  "release",
  "schedule",
  "row",
] as const;

export type FileRecordKind = (typeof fileRecordKinds)[number];

export const isFileRecordKind = (kind: string): kind is FileRecordKind =>
  fileRecordKinds.some((one) => one === kind);

// The kinds of record a shared page shows: every kind but a private page's row.
export const pageRecordKindSchema = z.enum(fileRecordKinds).exclude(["row"]);

export type PageRecordKind = z.infer<typeof pageRecordKindSchema>;

export const pageRecordKinds: readonly PageRecordKind[] =
  pageRecordKindSchema.options;

// A record as a page shows it: its files, and, beside its draft, its live files.
interface ShowingFiles {
  files?: Readonly<Record<string, readonly FileRef[]>> | undefined;
  draft?: { live?: ShowingFiles | undefined } | undefined;
}

// The file a record's row shows in a column, in its values or its live values beside a draft, the
// only two places a page names one, or undefined where it shows no such file there.
export const fileShown = (
  row: ShowingFiles,
  columnId: string,
  fileId: string,
): FileRef | undefined =>
  [row.files, row.draft?.live?.files]
    .flatMap((held) => new Map(Object.entries(held ?? {})).get(columnId) ?? [])
    .find(({ id }) => id === fileId);

// The names of the files a change adds and removes, told apart by their IDs, so a file replaced by
// another of the same name is both.
export function filesChanged(
  before: readonly FileRef[],
  after: readonly FileRef[],
): FilesChange {
  const namesNotIn = (
    files: readonly FileRef[],
    others: readonly FileRef[],
  ) => {
    const ids = new Set(others.map(({ id }) => id));
    return files.filter(({ id }) => !ids.has(id)).map(({ name }) => name);
  };
  return {
    added: namesNotIn(after, before),
    removed: namesNotIn(before, after),
  };
}

// The files a change to a record's column added and removed.
export const filesChangedIn = (
  before: ShowingFiles,
  after: ShowingFiles,
  columnId: string,
): FilesChange =>
  filesChanged(
    new Map(Object.entries(before.files ?? {})).get(columnId) ?? [],
    new Map(Object.entries(after.files ?? {})).get(columnId) ?? [],
  );

// The most first bytes any type's signature reads.
export const signatureBytes = Math.max(
  ...typeEntries.flatMap(([, { signature }]) =>
    (signature ?? []).map(({ at, bytes }) => at + bytes.length),
  ),
);

// The type a name's ending gives it, ignoring letter case, or undefined where none is allowed.
export function typeOfName(name: string): FileType | undefined {
  const dot = name.lastIndexOf(".");
  if (dot < 0) return undefined;
  const ending = name.slice(dot + 1).toLowerCase();
  return typeEntries.find(([, { endings }]) =>
    (endings as readonly string[]).includes(ending),
  )?.[0];
}

// Whether a piece of a text file holds a byte no text does.
const holdsNull = (bytes: Uint8Array): boolean => bytes.includes(nullByte);

// Whether a file's first bytes are what its type says, given at least `signatureBytes` of them or
// the whole file. A text file's first piece is checked for a null byte here, and each later piece
// as it comes.
export function startsAsType(type: FileType, first: Uint8Array): boolean {
  // The type is always one of the fixed types.
  // eslint-disable-next-line security/detect-object-injection
  const { signature } = fileTypes[type];
  if (signature === undefined) return !holdsNull(first);
  return signature.every(({ at, bytes }) =>
    bytes.every((byte, index) => first[at + index] === byte),
  );
}

// Whether a piece of a file, as it arrives, fits its type: the first starts as its type says, and
// no piece of a text file holds a null byte.
export function pieceFitsType(
  type: FileType,
  piece: Uint8Array,
  first: boolean,
): boolean {
  if (first) return startsAsType(type, piece);
  // The type is always one of the fixed types.
  // eslint-disable-next-line security/detect-object-injection
  return fileTypes[type].signature !== undefined || !holdsNull(piece);
}

// A file's name as it is kept: without any folders, anything plain text never holds, or space at
// either end, or undefined when nothing is left.
export function tidyName(name: string): string | undefined {
  const folders = Math.max(name.lastIndexOf("/"), name.lastIndexOf("\\"));
  const tidied = plainTextOf(name.slice(folders + 1)).trim();
  return tidied === "" ? undefined : tidied;
}

// The words an upload to a column is refused with when the file it names isn't one a Files column
// takes, or the name, type and size it is kept with, given its name and size as sent, if any.
export function checkedUpload(
  called: string,
  sentName: string | undefined,
  size: number | undefined,
): { name: string; type: FileType; size: number } | { refusal: string } {
  const name = sentName === undefined ? undefined : tidyName(sentName);
  if (name === undefined) {
    return { refusal: `Choose a file with a name for ${called}.` };
  }
  if (name.length > fileLimits.nameLength) {
    return { refusal: `Choose a file with a shorter name for ${called}.` };
  }
  const type = typeOfName(name);
  if (type === undefined) return { refusal: notTakenType(called, name) };
  if (size === undefined || size === 0) {
    return {
      refusal: `Choose a file with something in it for ${called}, not ${name}.`,
    };
  }
  if (size > fileLimits.bytes) {
    return {
      refusal: `Choose a file up to ${inMegabytes(fileLimits.bytes)} for ${called}, not ${name}.`,
    };
  }
  return { name, type, size };
}

// The image types a screenshot is pasted as, by the type the browser gives it.
const pastedImageTypes: ReadonlyMap<string, FileType> = new Map([
  ["image/png", "png"],
  ["image/jpeg", "jpeg"],
  ["image/gif", "gif"],
  ["image/webp", "webp"],
]);

// The name a pasted file is kept with: an image under the name the browser gives one copied with
// none, such as image.png for a screenshot, is named by when it was pasted and its type's
// ending, such as Screenshot 2026-12-03 at 14.05.32.png; any other keeps its own.
export function pastedFileName(
  name: string,
  mediaType: string,
  pasted: string,
): string {
  const type = pastedImageTypes.get(mediaType);
  if (type === undefined) return name;
  // The type is always one of the fixed types.
  // eslint-disable-next-line security/detect-object-injection
  const { endings } = fileTypes[type];
  return (endings as readonly string[]).some(
    (ending) => name === `image.${ending}`,
  )
    ? `Screenshot ${pasted}.${endings[0]}`
    : name;
}

export const tooManyFiles = (called: string) =>
  `${called} takes up to ${String(fileLimits.perCell)} files.`;

export const notTakenType = (called: string, name: string) =>
  `Choose an image, PDF or document for ${called}, not ${name}.`;
