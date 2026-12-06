// SPDX-License-Identifier: Apache-2.0

// What the caps on private pages and on tables' added columns share: how a refusal words a count,
// how many more fit, and whether a change passes a cap.

// A count as a refusal words it, grouped as in "5,000".
export const capped = (count: number): string => count.toLocaleString("en");

// How many more fit under a cap, with as many already held.
export const roomLeft = (most: number, held: number): number =>
  Math.max(0, most - held);

// Whether adding as many as given to those held passes a cap; adding none asks whether those held
// already do.
export const passesCap = (most: number, held: number, adding = 0): boolean =>
  held + adding > most;
