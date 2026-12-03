// SPDX-License-Identifier: Apache-2.0

// The records a Record column offers as its choices, alike on every table: the people People's
// offer, and the features the plan's offer.

import type { Choice, List, Person } from "@fathom/shared";
import { isPending } from "./grid-drafts.ts";
import type { Identified, IdentifiedChoice } from "./identified.ts";
import { choice } from "./lists.ts";
import { isHire, rowName } from "./people-rows.ts";
import { identifiedLabel, type TableChoices } from "./projects.ts";
import type { LinkableRecords } from "./added-columns.ts";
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

// A person a People Record column may link to, named as their row is.
export interface PersonChoice extends Choice {
  person: Person;
}

// The people a People Record column may link a row to, by name, made once for each
// set of people, lists and day, as the reporting columns are: people only, never planned hires,
// those who have left by today still shown where linked.
const peopleMade = new WeakMap<
  readonly Person[],
  { day: string; lists: readonly List[]; choices: PersonChoice[] }
>();

export function linkablePeople(
  people: readonly Person[],
  lists: readonly List[],
  today: string,
): PersonChoice[] {
  const made = peopleMade.get(people);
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
  peopleMade.set(people, { day: today, lists, choices });
  return choices;
}

// The records a Record column on the plan may link to, named as other pickers of
// them are, each with its record, so Metrics can link to it; made once for each set of records.
const recordsMade = new WeakMap<
  readonly (Identified & GridRecord)[],
  IdentifiedChoice[]
>();

export function linkableRecords(
  records: readonly (Identified & GridRecord)[],
): IdentifiedChoice[] {
  const made = recordsMade.get(records);
  if (made !== undefined) return made;
  const choices = linkableChoices(records, {
    offer: (record, retired) => ({
      ...choice(record.id, identifiedLabel(record), retired),
      record,
    }),
  });
  recordsMade.set(records, choices);
  return choices;
}

// The records the plan's Record columns may link to: its features, and people by name, as owners are
// offered. Those who have left are sent only where the reader's plan names them, or to a role that sees
// end dates.
export const planLinkable = (
  choices: Pick<TableChoices, "features" | "people">,
): LinkableRecords => ({
  features: linkableRecords(choices.features),
  people: choices.people,
});
