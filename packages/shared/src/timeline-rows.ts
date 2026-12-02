// SPDX-License-Identifier: Apache-2.0

// The rows on a table's timeline, as its view keeps them: each the record it names, by key or
// identifier, and the colour it keeps, written short so the view stays short in the address; which
// of them show, and adding and removing them.

import { type PaletteColour, paletteColours } from "./palette.ts";

// The most rows a table's timeline holds, so its view stays short in the address.
export const timelineLimit = 200;

// A row as the view keeps it: the record's key, where its kind has one, or its identifier, then a
// full stop and the place of its colour in the palette, such as P-12.3.
export const timelineEntryPattern = /^[\w-]{1,64}\.\d{1,2}$/;

// The record a row names, before its colour.
export const timelineRef = (entry: string): string =>
  entry.slice(0, entry.lastIndexOf("."));

// A row on the timeline: the record it names, by key or identifier, and its colour.
export interface TimelineEntry {
  ref: string;
  colour: PaletteColour;
}

const colourAt = (place: number): PaletteColour =>
  paletteColours[place % paletteColours.length] as PaletteColour;

export const entriesOf = (timeline: readonly string[]): TimelineEntry[] =>
  timeline.map((entry) => ({
    ref: timelineRef(entry),
    colour: colourAt(Number(entry.slice(entry.lastIndexOf(".") + 1))),
  }));

export const timelineOf = (entries: readonly TimelineEntry[]): string[] =>
  entries.map(
    ({ ref, colour }) => `${ref}.${String(paletteColours.indexOf(colour))}`,
  );

// Each row the view shows, in the order added, with its record, matched by any of the record's
// refs, its key or its identifier; a row whose record the view leaves out, or that is gone, isn't
// shown.
export function rowsShown<Rec>(
  entries: readonly TimelineEntry[],
  records: readonly Rec[],
  refsOf: (record: Rec) => readonly string[],
): { record: Rec; colour: PaletteColour }[] {
  const byRef = new Map(
    records.flatMap((record) =>
      refsOf(record).map((ref) => [ref, record] as const),
    ),
  );
  return entries.flatMap(({ ref, colour }) => {
    const record = byRef.get(ref);
    return record === undefined ? [] : [{ record, colour }];
  });
}

// The palette's next colour after the last row's, round the palette, so a row keeps its colour as
// others come and go.
const nextColour = (timeline: readonly string[]): PaletteColour => {
  const last = entriesOf(timeline).at(-1);
  return last === undefined
    ? colourAt(0)
    : colourAt(paletteColours.indexOf(last.colour) + 1);
};

const holds = (timeline: readonly string[], ref: string) =>
  timeline.some((entry) => timelineRef(entry) === ref);

// The timeline with a row added in the next colour, unless it is on already or the timeline is full.
export function withRow(timeline: readonly string[], ref: string): string[] {
  if (holds(timeline, ref) || timeline.length >= timelineLimit) {
    return [...timeline];
  }
  return [...timeline, ...timelineOf([{ ref, colour: nextColour(timeline) }])];
}

export const withoutRow = (
  timeline: readonly string[],
  ref: string,
): string[] => timeline.filter((entry) => timelineRef(entry) !== ref);

// The timeline with every row given added that isn't on it yet, in the order given, each in its next
// colour, up to the limit, with how many were added and whether the limit cut it short.
export function withAll(
  timeline: readonly string[],
  refs: readonly string[],
): { timeline: string[]; added: number; cut: boolean } {
  const wanted = [...new Set(refs)].filter((ref) => !holds(timeline, ref));
  const room = Math.max(0, timelineLimit - timeline.length);
  const adding = wanted.slice(0, room);
  return {
    timeline: adding.reduce<string[]>(withRow, [...timeline]),
    added: adding.length,
    cut: adding.length < wanted.length,
  };
}
