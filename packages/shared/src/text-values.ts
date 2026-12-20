// SPDX-License-Identifier: Apache-2.0

// The values text columns hold: plain text with no formatting, on one line, and never empty.

import { z } from "zod";
import { isPlainText, plainTextNeeded } from "./text.ts";

// The most characters a text column's value may hold.
export const textLimit = 200;

// Text as kept: trimmed, with each line break written alike, whatever the system it was typed on.
export const tidiedText = (text: string): string =>
  text.replace(/\r\n?/gu, "\n").trim();

const textFault = (text: string) => {
  if (text.includes("\n")) return "lines";
  if (!isPlainText(text)) return "hidden";
  return text.length > textLimit ? "length" : undefined;
};

export const fitsTextColumn = (text: string): boolean =>
  textFault(text) === undefined;

// Why a text column refuses a value, in the words its cell uses, or undefined. Hidden characters are
// refused as every other plain text field refuses them.
export function textRefusal(column: string, text: string): string | undefined {
  switch (textFault(text)) {
    case "lines":
      return `${column}: use one line`;
    case "hidden":
      return plainTextNeeded;
    case "length":
      return `${column}: use ${textLimit.toLocaleString("en")} characters or fewer`;
    case undefined:
      return undefined;
  }
}

// A text asked for, tidied, or null for none, as empty text is; its column checks the rest.
export const textValueSchema = z
  .string()
  .nullable()
  .transform((text) => {
    const tidied = text === null ? "" : tidiedText(text);
    return tidied === "" ? null : tidied;
  });
