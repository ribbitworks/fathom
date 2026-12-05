// SPDX-License-Identifier: Apache-2.0

// A Files cell's value holds each file whole, as text, so its name, type and size go with it
// wherever a value goes, such as a form, a change being saved and Undo; a file's details never
// change once it is uploaded.

import { type FileRef, fileRefSchema } from "@fathom/shared";
import type { CellValue } from "./table-view.ts";

const fileText = ({ id, name, type, size }: FileRef) =>
  JSON.stringify([id, name, type, size]);

const fileOf = (text: string): FileRef[] => {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed)) return [];
    const [id, name, type, size] = parsed as unknown[];
    const file = fileRefSchema.safeParse({ id, name, type, size });
    return file.success ? [file.data] : [];
  } catch {
    return [];
  }
};

export const filesValue = (files: readonly FileRef[]): string[] =>
  files.map(fileText);

export const filesIn = (value: CellValue): FileRef[] =>
  Array.isArray(value) ? value.flatMap(fileOf) : [];

export const fileNamesIn = (value: CellValue): string[] =>
  filesIn(value).map(({ name }) => name);

export const fileIdsIn = (value: CellValue): string[] =>
  filesIn(value).map(({ id }) => id);
