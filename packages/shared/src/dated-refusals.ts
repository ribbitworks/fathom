// SPDX-License-Identifier: Apache-2.0

// The refusals of a change dated outside the days it may take effect, wherever it is checked. Each
// takes its day already in words: the server's in English, the browser's in its reader's language.

export const changesNotBefore = (what: string, dayWords: string): string =>
  `Changes to ${what} cannot be made before ${dayWords}.`;

export const notBeforeStart = (startWords: string): string =>
  `Changes to this person cannot be made before ${startWords}, their start date.`;

export const notAfterEnd = (endWords: string): string =>
  `Changes to this person cannot be made after ${endWords}, their end date.`;

// A change on another day than today, which this role can't make.
export const notOnOtherDay = (what: string, later: boolean): string =>
  `This role can't change ${what} on ${later ? "a later" : "an earlier"} day.`;
