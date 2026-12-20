// SPDX-License-Identifier: Apache-2.0

// The words of a refusal of a value of the wrong kind in a record's column, wherever the column is
// edited: under a table's row, in a details panel or in a New form, as UI Conventions sets out.

export const daySample = "2026-10-31";
export const monthSample = "2027-03";
export const numberSample = "1234.5";

// Words that also stand in a longer sentence, such as a turned-off control's reason, as a refusal
// of their own.
export const asSentence = (words: string) => `${words}.`;

// Such as There is no such list.
export const noSuch = (thing: string) => `There is no such ${thing}.`;

// What can't change once a column is made, said beside its field and in the server's refusal.
export const fixedType = "A column's type can't change";
export const fixedTable = "A Record column's table can't change";
export const fixedDating = "A column can't start or stop changing over time";

export const unseenTier =
  "Choose a list, or a visibility, whose details this role can see.";
export const retiredList = "Choose a list that is not retired.";

// Such as Another list has that name.
export const nameTaken = (kind: string) => `Another ${kind} has that name.`;

// Such as Description is too long.
export const tooLong = (label: string) => `${label} is too long.`;

// The names a pattern gives a stream's cycles, which are many.
export const namesTooLong = "Names are too long.";

// Such as Type a date for Start, such as 2026-10-31.
export const typeFor = (noun: string, label: string, sample: string) =>
  `Type a ${noun} for ${label}, such as ${sample}.`;
