// SPDX-License-Identifier: Apache-2.0

// Refusals' words, written once for the server and the screens: a value of the wrong kind in a
// record's column, wherever the column is edited, as UI Conventions sets out, and others shown in
// more than one place, such as sign-in's or a list's.

import { capped } from "./caps.ts";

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

// Such as Desk is too long. Use 200 characters or fewer.
export const tooLongAt = (label: string, most: number) =>
  `${tooLong(label)} Use ${capped(most)} characters or fewer.`;

// Such as Desk: use one line.
export const oneLineFor = (label: string) => `${label}: use one line.`;

// Such as This person has no manager yet. Choose a manager, or leave Reporting since empty.
export const noManagerYet = (reportingSince: string) =>
  `This person has no manager yet. Choose a manager, or leave ${reportingSince} empty.`;

export const duplicateChoice = nameTaken("choice");
export const unknownTimeZone = "Fathom does not know that time zone.";
export const tooManyAttempts =
  "Too many attempts. Wait a minute, then try again.";

// The names a pattern gives a stream's cycles, which are many.
export const namesTooLong = "Names are too long.";

// Such as Type a date for Start, such as 2026-10-31.
export const typeFor = (noun: string, label: string, sample: string) =>
  `Type a ${noun} for ${label}, such as ${sample}.`;
