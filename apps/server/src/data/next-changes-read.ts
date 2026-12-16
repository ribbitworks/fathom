// SPDX-License-Identifier: Apache-2.0

// Each person's Next change on the People table, live and as drafts make it: the reader's version of
// a draft, and the submitted one beneath their private change. Part of the data access layer.

import type { Actor } from "../access.ts";
import type { Transaction } from "./changes.ts";
import { type Draft, eachShown, type Recorded } from "./draft-records.ts";
import { type NextChange, nextChangeOf } from "./next-change.ts";
import { readTimelines } from "./person-timeline-reads.ts";
import { text } from "./reporting.ts";
import type { TableColumns } from "./values.ts";

export interface NextChanges {
  own: NextChange;
  // As the submitted draft beneath the reader's private change makes it, where there is one.
  beneath: NextChange | undefined;
}

// The Next change of each person live, after the day shown.
export async function readNextChanges(
  reader: Transaction,
  actor: Actor,
  {
    live,
    drafts,
    columns,
    today,
    day,
  }: {
    live: ReadonlyMap<string, Recorded>;
    drafts: ReadonlyMap<string, Draft>;
    columns: TableColumns;
    today: string;
    day: string;
  },
): Promise<Map<string, NextChanges>> {
  const nextsOf = async (
    ids: readonly string[],
    made: ReadonlyMap<string, Draft>,
  ) => {
    const timelines = await readTimelines(reader, actor, ids, today, {
      drafts: made,
      columns,
      people: ids.map((id) => {
        const person = live.get(id);
        return {
          id,
          start: text(person?.startDate),
          end: text(person?.endDate),
        };
      }),
    });
    return new Map(
      [...timelines].map(([id, { days, plannedReports }]) => [
        id,
        nextChangeOf(days, day, { today, plannedReports }),
      ]),
    );
  };
  const beneath = new Map(
    [...drafts].flatMap(([id, { shared }]): [string, Draft][] =>
      shared?.action === "changed" && live.has(id) ? [[id, shared]] : [],
    ),
  );
  const own = await nextsOf([...live.keys()], drafts);
  const beneathNexts =
    beneath.size === 0
      ? new Map<string, NextChange>()
      : await nextsOf([...beneath.keys()], beneath);
  return new Map(
    [...own].map(([id, next]) => [
      id,
      { own: next, beneath: beneathNexts.get(id) },
    ]),
  );
}

// People's drafts on the day shown, each holding the Next change it makes among its fields. A draft
// may move that though none of its other changes applies on the day, such as a line from a later day,
// so it is then a draft of Next change alone.
export const withNextChanges = (
  stored: ReadonlyMap<string, Draft>,
  onDay: ReadonlyMap<string, Draft>,
  nexts: ReadonlyMap<string, NextChanges>,
): Map<string, Draft> =>
  eachShown(stored, (id, one) => {
    const isBeneath =
      one.unpublished !== true && stored.get(id)?.unpublished === true;
    const now = isBeneath ? onDay.get(id)?.shared : onDay.get(id);
    const next = isBeneath ? nexts.get(id)?.beneath : nexts.get(id)?.own;
    return next === undefined ||
      next.drafted === next.live ||
      one.action !== "changed"
      ? now
      : {
          ...(now ?? one),
          fields: { ...now?.fields, nextChange: next.drafted ?? null },
        };
  });
