// SPDX-License-Identifier: Apache-2.0

// The records a Link to another table column offers as its choices, alike on every table, and the
// people People's offer.

import type { Choice, List, Person } from "@fathom/shared";
import { isPending } from "./grid-drafts.ts";
import { choice } from "./lists.ts";
import { isHire, rowName } from "./people-rows.ts";
import type { GridRecord } from "./record-table.ts";

const byName = new Intl.Collator(undefined, { sensitivity: "base" });

// The records a link column may link to, A to Z by name: those Fathom holds, so none drafted to be
// added or still being added, and, no longer offered but still shown where linked, those drafted to
// be removed or otherwise gone, such as someone who has left.
export function linkableChoices<Rec extends GridRecord, Offered extends Choice>(
  records: readonly Rec[],
  {
    offer,
    gone = () => false,
  }: {
    offer: (record: Rec, retired: boolean) => Offered;
    gone?: (record: Rec) => boolean;
  },
): Offered[] {
  return records
    .filter(
      (record) => record.draft?.action !== "created" && !isPending(record),
    )
    .map((record) =>
      offer(record, record.draft?.action === "deleted" || gone(record)),
    )
    .sort((one, other) => byName.compare(one.label, other.label));
}

// A person a People Link to another table column may link to, named as their row is.
export interface PersonChoice extends Choice {
  person: Person;
}

// The people a People Link to another table column may link a row to, by name, made once for each
// set of people, lists and day, as the reporting columns are: people only, never planned hires,
// those who have left by today still shown where linked.
const linkableMade = new WeakMap<
  readonly Person[],
  { day: string; lists: readonly List[]; choices: PersonChoice[] }
>();

export function linkablePeople(
  people: readonly Person[],
  lists: readonly List[],
  today: string,
): PersonChoice[] {
  const made = linkableMade.get(people);
  if (made?.day === today && made.lists === lists) return made.choices;
  const choices = linkableChoices(
    people.filter((person) => !isHire(person)),
    {
      offer: (person, retired) => ({
        ...choice(person.id, rowName(person, lists), retired),
        person,
      }),
      gone: (person) => person.endDate != null && person.endDate < today,
    },
  );
  linkableMade.set(people, { day: today, lists, choices });
  return choices;
}
