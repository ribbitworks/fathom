// SPDX-License-Identifier: Apache-2.0

// The rules for filling a planned hire as People can tell them: which hires can be filled, who can
// fill one, and what the form holds. The server checks each again, along with those People cannot
// tell, such as a person who has not started the hire they filled before.

import {
  carriedByFill,
  type HireFill,
  ledByFill,
  leftBy,
  type List,
  type Person,
  type PersonFeatureTeam,
} from "@fathom/shared";
import { isHire, stateMeaning } from "./people-rows.ts";
import { heldBack } from "./grid-drafts.ts";
import { notYetLive } from "./draft-marks.ts";
import type { PeopleData } from "./people.ts";
import { withChangeShown } from "./person-change.ts";
import type { FormUnits } from "./record-editing.tsx";
import type { CellValue } from "./table-view.ts";

// A fill being entered in a planned hire's details panel: the hire, whether a new or an existing
// person fills it, the values entered by column, the units its numbers are in, and whether it is
// being saved.
export interface HireFilling {
  hireId: string;
  by: HireFill["by"];
  values: Record<string, CellValue>;
  units: FormUnits;
  saving?: boolean;
}

export const newFilling = (
  hire: Pick<Person, "id">,
  units: FormUnits,
): HireFilling => ({
  hireId: hire.id,
  by: "new person",
  values: {},
  units,
});

// The people as they show while a fill saves, as the server drafts them. The hire is marked filled.
// A person chosen takes its position and moves to the manager given, and a planned manager's
// planned hires move to them.
export const withFill =
  (
    hire: Pick<Person, "id" | "positionId" | "manager" | "isManager">,
    request: HireFill,
    now: string,
  ) =>
  (data: PeopleData): PeopleData => {
    const filler = request.by === "existing person" ? request.personId : null;
    const managerId =
      request.managerId === undefined
        ? (hire.manager?.id ?? null)
        : request.managerId;
    return {
      ...data,
      people: data.people.map((other) => {
        if (other.id === hire.id) return { ...other, filler };
        if (
          filler !== null &&
          hire.isManager === true &&
          reportsTo(hire)(other)
        ) {
          return withChangeShown(
            other,
            { managerId: filler },
            data.people,
            now,
          );
        }
        if (other.id !== filler) return other;
        // Someone given no manager, or already reporting to the one given, keeps the line they have.
        const moves =
          managerId !== null && managerId !== (other.manager?.id ?? null);
        return withChangeShown(
          other,
          {
            ...(typeof hire.positionId === "string"
              ? { positionId: hire.positionId }
              : {}),
            ...(moves ? { managerId } : {}),
            ...(moves &&
            request.by === "existing person" &&
            request.managerFrom !== undefined
              ? { managerFrom: request.managerFrom }
              : {}),
            ...(hire.isManager === true ? { isManager: true } : {}),
          },
          data.people,
          now,
        );
      }),
    };
  };

// Whether a row is a planned hire reporting to the hire given, which filling a planned manager moves
// to whoever fills it.
export const reportsTo =
  (hire: Pick<Person, "id">) =>
  (row: Person): boolean =>
    isHire(row) && row.manager?.id === hire.id;

// Whether a person is the one a fill made or chose.
export const filledBy =
  (request: HireFill) =>
  ({ id, employeeId }: Pick<Person, "id" | "employeeId">): boolean =>
    request.by === "new person"
      ? employeeId === request.employeeId
      : id === request.personId;

export const fillQuestion = {
  title: "Stop filling this planned hire?",
  keep: "Keep filling",
};

// Whether a planned hire can be filled as its row stands: approved, not already being filled,
// and no draft adding it, removing it, changing its manager, or rejected.
export function canFill(hire: Person, lists: readonly List[]): boolean {
  if (
    !isHire(hire) ||
    hire.filler !== undefined ||
    heldBack(hire) ||
    notYetLive(hire.draft) ||
    hire.draft?.state === "rejected" ||
    hire.draft?.changed.includes("managerId") === true
  ) {
    return false;
  }
  return stateMeaning(lists, hire.stateId) === "open";
}

// Who may be chosen to fill a hire: people with no draft of their own, who have not left, are not
// filling another hire in a draft, and are not the manager chosen, who cannot report to themself.
export function fillCandidates(
  people: readonly Person[],
  managerId: string | undefined,
  day: string,
): Person[] {
  const filling = new Set(people.map(({ filler }) => filler));
  return people.filter(
    (one) =>
      !isHire(one) &&
      one.draft === undefined &&
      !heldBack(one) &&
      !filling.has(one.id) &&
      one.id !== managerId &&
      !leftBy(one, day),
  );
}

// Whether a hire reports to a planned manager, whom a person cannot report to.
export const underPlannedManager = (
  hire: Person,
  people: readonly Person[],
): boolean => people.some((one) => one.id === hire.manager?.id && isHire(one));

// Whether someone chosen to fill a hire would change manager.
export const wouldMove = (
  person: Person | undefined,
  managerId: string | undefined,
): boolean =>
  person !== undefined &&
  managerId !== undefined &&
  person.manager?.id !== managerId;

// What a fill says about the manager, when it is not the hire's own.
export const managerChange = (
  hire: Person,
  managerId: string | undefined,
): { managerId?: string | null } =>
  managerId === hire.manager?.id ? {} : { managerId: managerId ?? null };

// The id a fill's person goes by until they're added, or when the reader doesn't see them.
export const newPersonId = "new-person";

// A feature team a fill has its person lead, from a day.
export interface TeamTakenOn {
  team: PersonFeatureTeam;
  from: string;
}

// Whom a fill would make of the hire: someone already in Fathom, or a new person, and when they
// start, if a day is known.
export interface FillingPerson {
  id: string;
  startDate: string | null;
}

// The feature teams a planned hire's person leads once the fill is approved, each from its first
// day, as the server carries them, judged as if approved today.
export function teamsTakenOn(
  hire: Pick<Person, "teamsCarried">,
  person: FillingPerson,
  day: string,
): TeamTakenOn[] {
  const teams = hire.teamsCarried ?? [];
  const led = ledByFill(
    carriedByFill(
      {
        leads: teams.flatMap(({ team, leads }) =>
          leads.map((record) => ({ teamId: team.id, ...record })),
        ),
      },
      person,
      day,
    ),
  );
  return teams.flatMap(({ team }): TeamTakenOn[] => {
    const from = led.get(team.id);
    return from === undefined ? [] : [{ team, from }];
  });
}
