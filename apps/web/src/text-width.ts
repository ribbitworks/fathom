// SPDX-License-Identifier: Apache-2.0

// How wide text is drawn: at the extra-small size, which timeline labels are fitted by, and in a
// table's characters, which its columns are.

import { theme } from "./theme.ts";

interface Measuring {
  font: string;
  measureText: (text: string) => { width: number };
}

// About how wide a character is at the extra-small size, where nothing can measure it.
export const characterWidth = 7;

// The weights labels are drawn at: plain, or the medium of a release's or a date's name.
export type Weight = 400 | 500;

export const widthOf = (text: string, measuring: Measuring | undefined) =>
  measuring === undefined
    ? text.length * characterWidth
    : measuring.measureText(text).width;

// A canvas measuring in the app's font, where the browser has one.
export function measuringContext(): Measuring | undefined {
  if (typeof OffscreenCanvas === "undefined") return undefined;
  return new OffscreenCanvas(1, 1).getContext("2d") ?? undefined;
}

// The extra-small size, three quarters of the page's own, so it follows a larger browser font size.
const extraSmall = (): number =>
  0.75 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize);

// The font a label is drawn in, at its weight.
export const fontOf = (weight: Weight, size: number): string =>
  `${String(weight)} ${String(size)}px ${String(theme.fontFamily)}`;

let measuring: Measuring | undefined | null = null;
const widths = new Map<string, number>();

// Each kept once the page's fonts have loaded, since one measured before would be in the font
// standing in.
function measuredIn(font: string, text: string, context: Measuring): number {
  const key = `${font}\n${text}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  context.font = font;
  const width = widthOf(text, context);
  if (document.fonts.status === "loaded") widths.set(key, width);
  return width;
}

const canvas = (): Measuring | undefined => {
  if (measuring === null) measuring = measuringContext();
  return measuring;
};

// Measured as the browser draws it, so names in wide scripts, such as Korean, fit.
export function textWidth(text: string, weight: Weight = 400): number {
  const context = canvas();
  if (context === undefined) return widthOf(text, undefined);
  return measuredIn(fontOf(weight, extraSmall()), text, context);
}

// Any size gives the same share of a character, and a large one gives it finely.
const charsSize = 100;

// How many of the app's characters, as CSS's ch counts them, text is as wide as, so a table's column
// fits what its cells draw rather than their count of characters, most narrower than a 0. Its
// count of characters where nothing can measure it.
export function textChars(text: string, weight: Weight = 400): number {
  const context = canvas();
  if (context === undefined) return text.length;
  return (
    measuredIn(fontOf(weight, charsSize), text, context) /
    measuredIn(fontOf(400, charsSize), "0", context)
  );
}

// The app's fonts a table's characters are measured in, at a cell's weight and a box's, loading,
// while any has yet to: a canvas measures in the font standing in until then. A font that can't be
// fetched counts as loaded, since its stand-in is what the page draws. None where the browser can't
// say.
export function charsFontsLoading(): Promise<unknown> | undefined {
  const { fonts } = document;
  const wanted = ([400, 500] as const).map((weight) =>
    fontOf(weight, charsSize),
  );
  if (
    typeof fonts.check !== "function" ||
    wanted.every((font) => fonts.check(font))
  ) {
    return undefined;
  }
  return Promise.allSettled(wanted.map((font) => fonts.load(font)));
}
