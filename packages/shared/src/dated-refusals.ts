// SPDX-License-Identifier: Apache-2.0

// The refusals of a change dated outside the days it may take effect, wherever it is checked.

import { dayInWords } from "./days.ts";

export const changesNotBefore = (what: string, day: string): string =>
  `Changes to ${what} cannot be made before ${dayInWords(day)}.`;

export const notBeforeStart = (start: string): string =>
  `Changes to this person cannot be made before ${dayInWords(start)}, their start date.`;

export const notAfterEnd = (end: string): string =>
  `Changes to this person cannot be made after ${dayInWords(end)}, their end date.`;
