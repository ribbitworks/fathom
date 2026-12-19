// SPDX-License-Identifier: Apache-2.0

// Which features and activities are staffed, as drafts make the allocations and as they are live,
// and the marks of the drafts that make the two differ. Part of the data access layer.

import type { StaffedDraft } from "@fathom/shared";
import { workOf } from "./allocation-kinds.ts";
import { monthsOf } from "./allocations.ts";
import { stableJson } from "./changes.ts";
import { type Recorded, takesBack } from "./draft-records.ts";
import {
  type RecordsState,
  shownIds,
  stateOf,
  versionOf,
} from "./record-state.ts";

const type = "allocation";

// The work an allocation gives a month, if it gives any.
const staffs = (record: Recorded | undefined): string | undefined =>
  record !== undefined &&
  Object.values(monthsOf(record)).some((percentage) => percentage !== null)
    ? workOf(record).id
    : undefined;

// The features and activities some allocation gives a month: as the reader's view of drafts makes
// the allocations, and as they are live, with, where the two differ, the marks of the allocations'
// drafts that change whether each is staffed, each mark told once.
export function staffedWork(state: RecordsState): {
  drafted: ReadonlySet<string>;
  live: ReadonlySet<string>;
  drafts: ReadonlyMap<string, StaffedDraft[]>;
} {
  const { live, drafts } = stateOf(state, type);
  const staffing = (version: (id: string) => Recorded | undefined) =>
    new Set(shownIds(state, type).flatMap((id) => staffs(version(id)) ?? []));
  const marks = new Map<string, Map<string, StaffedDraft>>();
  for (const [id, draft] of drafts) {
    const now = staffs(versionOf(state, type, id));
    const was = staffs(live.get(id));
    if (now === was) continue;
    const mark: StaffedDraft = {
      state: draft.state,
      ...(draft.unpublished === true ? { unpublished: true } : {}),
      ...(takesBack(draft) ? { takesBack: true } : {}),
    };
    for (const work of [now, was]) {
      if (work === undefined) continue;
      const held = marks.get(work) ?? new Map<string, StaffedDraft>();
      held.set(stableJson(mark), mark);
      marks.set(work, held);
    }
  }
  const drafted = staffing((id) => versionOf(state, type, id));
  const before = staffing((id) => live.get(id));
  return {
    drafted,
    live: before,
    drafts: new Map(
      [...marks]
        .filter(([work]) => drafted.has(work) !== before.has(work))
        .map(([work, held]) => [work, [...held.values()]]),
    ),
  };
}
