// SPDX-License-Identifier: Apache-2.0

// What the access history records of a People answer, worked out from the rows it sends.

import type { Person } from "@fathom/shared";
import { hiringPlanShown } from "./hires-filled.ts";
import type { NextChange, Revealed } from "./next-change.ts";

// Whether an answer sent anyone's Personal details, planned hires' details beyond their
// placeholders, planned reorganizations, or planned values, such as a coming Position, each
// recorded apart.
export interface PeopleViews {
  personal: boolean;
  hiringPlan: boolean;
  reorganizations: boolean;
  plannedValues: boolean;
}

type Reveals = Pick<NextChange, "revealedDrafted" | "revealedLive">;

// What a People read knows of the views its rows carry for the reader.
export interface PeopleSight {
  // Whether a person's row holds Personal details for the reader, by the columns it sees.
  personalInPeople: boolean;
  // Whether a hire's row holds Personal details for the reader.
  personalInHires: boolean;
  // Whether the days a team lead changes, which a hire's row carries, are seen and Personal for the
  // reader.
  personalInTeamDays: boolean;
  // Whether the reader sees the whole hiring plan.
  wholePlan: boolean;
  hires: ReadonlySet<string>;
  // What each person's Next change reveals, drafted or live, and as the submitted draft beneath a
  // private change makes it.
  nexts: ReadonlyMap<string, { own: Reveals; beneath?: Reveals | undefined }>;
  // On another day, whether the day itself shows planned reorganizations and planned values.
  onDay?: { reorganizations: boolean; plannedValues: boolean } | undefined;
}

// Each version of a person a row sends: the row itself, the live values its draft changes, and the
// submitted draft beneath a private change.
const versionsSent = (person: Person) => [
  person,
  person.draft?.live,
  person.draft?.shared?.fields,
];

const comingManager = (person: Person) =>
  versionsSent(person).some(
    (version) => typeof version?.comingFrom === "string",
  );

const comingValues = (person: Person) =>
  versionsSent(person).some(
    (version) =>
      typeof version?.comingPositionFrom === "string" ||
      typeof version?.comingIsManagerFrom === "string" ||
      version?.comingValuesFrom !== undefined,
  );

// The views an answer sending the rows given records, and who filled each hire where it sends that.
export function peopleViewsOf(
  sight: PeopleSight,
  sent: readonly Person[],
  filled: Readonly<Record<string, string>> = {},
): PeopleViews {
  const people = sent.filter(({ id }) => !sight.hires.has(id));
  const hires = sent.filter(({ id }) => sight.hires.has(id));
  const nextReveals = (revealed: Revealed) =>
    people.some(({ id }) => {
      const { own, beneath } = sight.nexts.get(id) ?? {};
      return [own, beneath].some(
        (next) =>
          next?.revealedDrafted.has(revealed) === true ||
          next?.revealedLive.has(revealed) === true,
      );
    });
  return {
    personal:
      (people.length > 0 && sight.personalInPeople) ||
      (hires.length > 0 && sight.personalInHires) ||
      (sight.personalInTeamDays &&
        hires.some(({ teamsCarried }) =>
          (teamsCarried ?? []).some(({ leads }) => leads.length > 0),
        )),
    hiringPlan:
      hiringPlanShown({
        wholePlan: sight.wholePlan,
        hires: hires.length,
        filled,
      }) || nextReveals("hiringPlan"),
    reorganizations:
      nextReveals("reorganizations") ||
      (sight.onDay === undefined
        ? people.some(comingManager)
        : sight.onDay.reorganizations),
    plannedValues:
      nextReveals("plannedValues") ||
      (sight.onDay === undefined
        ? people.some(comingValues)
        : sight.onDay.plannedValues),
  };
}
