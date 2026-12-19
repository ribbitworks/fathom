// SPDX-License-Identifier: Apache-2.0

// What the browser keeps for next time, such as a panel's width, read back.

// A number read back from the browser, or nothing where what was kept isn't one, as after a change
// by hand.
export const keptNumber = (kept: unknown): number | undefined =>
  typeof kept === "number" && Number.isFinite(kept) ? kept : undefined;
