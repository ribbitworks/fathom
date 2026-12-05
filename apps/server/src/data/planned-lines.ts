// SPDX-License-Identifier: Apache-2.0

// Changes of manager planned for a later day, which only those who see future reorganizations are
// told of. Part of the data access layer.

import type { Draft, Recorded } from "./draft-records.ts";
import { lineFields, text } from "./reporting.ts";

// Whether a person, as recorded or drafted, has a line planned for a later day: a planned
// reorganization, unlike the first line of someone not yet started, which starts on their start date.
export const plansLine = (person: Recorded, today: string): boolean => {
  const from = text(person.managerFrom);
  return from !== null && from > today && from !== text(person.startDate);
};

// People's drafts with no change of manager planned for a later day, for a reader who doesn't see
// future reorganizations: one is left out of a person drafted to be added too, and a change left with
// nothing goes. Each person's start, as recorded, tells a planned line from a first one.
export function withoutPlans(
  drafts: ReadonlyMap<string, Draft>,
  startOf: (id: string) => string | null | undefined,
  today: string,
): Map<string, Draft> {
  return new Map(
    [...drafts].flatMap(([id, draft]): [string, Draft][] => {
      const planned =
        draft.action !== "deleted" &&
        plansLine(
          {
            startDate:
              "startDate" in draft.fields || draft.action === "created"
                ? draft.fields.startDate
                : startOf(id),
            managerFrom: draft.fields.managerFrom,
          },
          today,
        );
      if (!planned) return [[id, draft]];
      const fields = Object.fromEntries(
        Object.entries(draft.fields).filter(
          ([field]) => !lineFields.has(field),
        ),
      );
      return draft.action === "changed" && Object.keys(fields).length === 0
        ? []
        : [[id, { ...draft, fields }]];
    }),
  );
}
