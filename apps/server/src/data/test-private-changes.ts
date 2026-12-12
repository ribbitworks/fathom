// SPDX-License-Identifier: Apache-2.0

// Fictional records and private changes for the unit tests of the check on publishing private
// changes: Kai, whose Site was Leeds, and Ben's private change to it.

import type { Maker } from "./draft-makers.ts";
import { type Draft, type Recorded } from "./draft-records.ts";
import { type Row } from "./private-versions.ts";

export const kai = "person-kai";
export const lisbon = "site-lisbon";
export const porto = "site-porto";
export const leeds = "site-leeds";

export const live: Recorded = { preferredName: "Kai Lindqvist", site: leeds };

export const published = (
  fields: Recorded,
  state: Draft["state"] = "waiting",
) =>
  ({
    action: "changed",
    fields,
    state,
    reason: null,
    sequence: 1,
  }) satisfies Draft;

export const removal = { ...published({}), action: "deleted" } satisfies Draft;

// A private change as publishing reads it: its own fields over the published draft.
export const privateChange = (
  fields: Recorded,
  startedFrom: Recorded,
  action = "changed",
): Row => ({
  recordType: "person",
  recordId: kai,
  userId: "user-ben",
  setId: "set-ben",
  action,
  fields,
  startedFrom,
  since: new Date(0),
  reason: null,
  writtenAt: new Date(0),
  sequence: 2,
});

// Who changed a draft: the last maker of each field, and everyone who changed it, in order.
export const maker = (
  fieldEditorIds: [string, string | null][],
  editorIds: (string | null)[],
  firstEditorId: string | null = editorIds[0] ?? null,
): Maker => ({
  madeBy: null,
  madeAs: null,
  madeAt: new Date(0),
  editors: [],
  fieldEditors: new Map(),
  fieldEditorIds: new Map(fieldEditorIds),
  editorIds,
  firstEditorId,
  needsOtherApprover: false,
  changedByUser: false,
});
