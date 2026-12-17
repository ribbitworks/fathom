// SPDX-License-Identifier: Apache-2.0

// A row's spots on a table's timeline, for tests: a day's and a cycle's.

import type { RowSpot } from "./date-timeline.ts";
import { formatDay } from "./day-formats.ts";

export const day = (key: string, name: string, on: string): RowSpot => ({
  key,
  name,
  first: on,
  last: on,
  words: formatDay(on),
});

export const cycle = (
  key: string,
  name: string,
  words: string,
  first: string,
  last: string,
): RowSpot => ({ key, name, first, last, words, band: words, named: true });
