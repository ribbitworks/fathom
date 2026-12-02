// SPDX-License-Identifier: Apache-2.0

// How wide text is drawn at the extra-small size, which timeline labels are fitted by.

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

// Measured as the browser draws it, so names in wide scripts, such as Korean, fit. Each is kept once
// the page's fonts have loaded, since one measured before would be in the font standing in.
export function textWidth(text: string, weight: Weight = 400): number {
  if (measuring === null) measuring = measuringContext();
  if (measuring === undefined) return widthOf(text, undefined);
  const font = fontOf(weight, extraSmall());
  const key = `${font}\n${text}`;
  const known = widths.get(key);
  if (known !== undefined) return known;
  measuring.font = font;
  const width = widthOf(text, measuring);
  if (document.fonts.status === "loaded") widths.set(key, width);
  return width;
}
