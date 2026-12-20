// SPDX-License-Identifier: Apache-2.0

// People's reporting lines as columns: Reports to, picking from the people and planned hires who
// may manage, and Reporting team, which follows from it.

import type { Choice, List, Person } from "@fathom/shared";
import {
  builtInColumnNames,
  hasMadeName,
  leftBy,
  removedWhenApplied,
} from "@fathom/shared";
import { noLongerOffered } from "./added-columns.ts";
import {
  ComingManager,
  comingKeys,
  liveWithComing,
} from "./coming-manager.tsx";
import { derivedColumn, isPending, renamingOf } from "./grid-drafts.ts";
import { notYetLive } from "./draft-marks.ts";
import { choice } from "./lists.ts";
import type { Column } from "./people-grid.tsx";
import { managersNamed } from "./people-live.ts";
import {
  aboutPerson,
  hireKind,
  isHire,
  positionLabel,
  reportingWords,
  rowName,
} from "./people-rows.ts";
import { leftWarning } from "./status-mark.tsx";
import type { CellValue } from "./table-view.ts";
import { madeOnce } from "./made-once.ts";

// What a planned hire has but a person does not.
export const hiresOnly = (kind: string) => kind === hireKind;

const collator = new Intl.Collator(undefined, { sensitivity: "base" });

// Whether someone is marked as a manager live, whatever their draft makes them.
const markedLive = (person: Person) =>
  person.draft?.changed.includes("isManager") === true
    ? person.draft.live.isManager === true
    : person.isManager === true;

// Whether someone, or a planned hire, may be given as a manager: live and marked as a manager live,
// so neither drafted to be added nor removed, unless the removal was rejected, nor still being
// added, and not gone by today, as far as the reader sees their end date. Fathom checks the rest,
// such as loops.
const mayManage = (person: Person, today: string) =>
  !removedWhenApplied(person) &&
  !notYetLive(person.draft) &&
  !isPending(person) &&
  markedLive(person) &&
  !leftBy(person, today);

export const byLabel = (choices: Choice[]) =>
  choices.sort((a, b) => collator.compare(a.label, b.label));

// The people and planned hires a row may report to, by name, each described by their position and
// the team they are on or whom they report to, so two with the same name are told apart, and, no
// longer offered, those who have gone, or are no longer marked as managers, while someone still
// reports to them.
function managerChoices(
  people: readonly Person[],
  lists: readonly List[],
  today: string,
): Choice[] {
  const named = managersNamed(people);
  const shown = new Set(people.map(({ id }) => id));
  const about = ({ positionId, manager, team }: Person) =>
    aboutPerson(
      positionLabel(lists, positionId),
      // A team not sent to this reader is left out rather than taken for a team with no name.
      manager && team !== undefined
        ? reportingWords(team, manager.preferredName)
        : undefined,
    );
  return byLabel([
    ...people.flatMap((person) => {
      const manages = mayManage(person, today);
      return manages || named.has(person.id)
        ? [
            {
              ...choice(person.id, rowName(person, lists), !manages),
              description: about(person),
            },
          ]
        : [];
    }),
    ...[...named]
      .filter(([id]) => !shown.has(id))
      .map(([id, name]) => choice(id, name, true)),
  ]);
}

// Each team someone is on, known by its manager, named as the server names it for the people on
// it: by its name, or by its manager's name while it has none. A team only a draft's live line
// names, with nobody on it now, is named by its manager as shown.
function teamChoices(people: readonly Person[]): Choice[] {
  const named = managersNamed(people);
  const teamOf = new Map<string, string | null>();
  for (const { manager, team } of people) {
    if (manager && team !== undefined) teamOf.set(manager.id, team);
  }
  const byId = new Map(people.map((person) => [person.id, person]));
  return byLabel(
    [...named].map(([id, name]) => {
      const manager = byId.get(id);
      const label = teamOf.has(id)
        ? (teamOf.get(id) ?? name)
        : (manager?.teamName ?? manager?.preferredName ?? name);
      return choice(id, label, false);
    }),
  );
}

export const asIds = (value: CellValue) => value as string[];

// A single choice as a cell's value: the one chosen, or none.
export const chosen = (id: string | null | undefined): string[] =>
  typeof id === "string" ? [id] : [];

// The columns made for each set of people, which stays the same while the page shows it, so the
// choices are not made again each time the table is drawn.
const madeFor = madeOnce<[Column, Column]>();

// The Reports to column, picking from the people and planned managers given, and the Reporting team
// column, which follows from it.
export const reportingColumns = (
  people: readonly Person[],
  lists: readonly List[],
  today: string,
): [Column, Column] =>
  madeFor(people, [lists, today], () =>
    makeReportingColumns(people, lists, today),
  );

function makeReportingColumns(
  people: readonly Person[],
  lists: readonly List[],
  today: string,
): [Column, Column] {
  const byId = new Map(people.map((person) => [person.id, person]));
  // People report only to people; a planned hire reports to a person or another planned hire.
  const hires = new Set(people.filter(isHire).map(({ id }) => id));
  const madeNames = new Set(people.filter(hasMadeName).map(({ id }) => id));
  // A team with no name of its own is named by its manager, so by a made name too.
  const madeTeams = new Set(
    people
      .filter((person) => hasMadeName(person) && !person.teamName)
      .map(({ id }) => id),
  );
  const manager: Column = {
    key: "managerId",
    kind: "choice",
    // Every built-in column is named.
    label: builtInColumnNames.get("managerId") as string,
    required: false,
    multiple: false,
    choices: managerChoices(people, lists, today),
    pickableOn: (offeredChoice, row, kind) =>
      !hires.has(offeredChoice.id) ||
      (hiresOnly(kind) && offeredChoice.id !== row?.id),
    emptyLabel: "No manager",
    choiceNoun: "manager",
    retiredLabel: noLongerOffered,
    value: (person) => chosen(person.manager?.id),
    live: (draft) => chosen(draft.live.managerId),
    change: (value) => ({ managerId: asIds(value)[0] ?? null }),
  };
  return [
    {
      ...manager,
      choiceFilledIn: (id) => madeNames.has(id),
      // A draft changing only the coming manager leaves today's as it is.
      live: (draft, person) =>
        chosen(
          draft.changed.includes("managerId") || person === undefined
            ? draft.live.managerId
            : person.manager?.id,
        ),
      changesWith: ["managerId", ...comingKeys],
      // Gone by today while someone still reports to them, for readers who may see when people leave.
      status: (person) =>
        person.managerLeft === true ? leftWarning : undefined,
      detailFacts: (person) => <ComingManager person={person} />,
      liveWords: (person) => liveWithComing(person, people),
    },
    derivedColumn<Person, Column>(
      {
        ...manager,
        key: "team",
        label: builtInColumnNames.get("team") as string,
        choices: teamChoices(people),
        choiceFilledIn: (id) => madeTeams.has(id),
        emptyLabel: "No team",
        readOnly: true,
        // The team's name is its manager's to change, so their draft renaming it marks it.
        changedElsewhere: (person) => {
          const manager = byId.get(person.manager?.id ?? "");
          // A team with no name is named by its manager, as they were before the draft.
          const was =
            manager?.draft?.live.teamName ??
            manager?.draft?.live.preferredName ??
            manager?.preferredName;
          const renaming = renamingOf(manager?.draft, "teamName", was);
          return renaming === undefined || was === undefined
            ? renaming
            : { ...renaming, was };
        },
        change: () => ({}),
      },
      ["managerId"],
    ),
  ];
}
