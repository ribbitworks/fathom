// SPDX-License-Identifier: Apache-2.0

// The kinds of record whose changes the change history records and shows, each of which the
// history names in words.

import { recordTypeSchema } from "./drafts.ts";

// A private page's columns are kinds of their own, apart from other tables' columns, since only
// the page's maker may see them, and so are its rows, with their values.
export const privateRecordKinds = [
  "private-page",
  "private-column",
  "private-row",
] as const;

export type PrivateRecordKind = (typeof privateRecordKinds)[number];

export const changedRecordKinds = [
  "list",
  "list-item",
  "choice-order",
  "field",
  "person",
  "planned-hire",
  "feature-team",
  "saved-view",
  "message",
  ...privateRecordKinds,
  ...recordTypeSchema.options,
] as const;

export type ChangedRecordKind = (typeof changedRecordKinds)[number];
