// SPDX-License-Identifier: Apache-2.0

// The People table's people as live or as the Draft menu shows them.

import {
  columnOfComing,
  leftBy,
  type Field,
  type Person,
  type PersonDraft,
  type Show,
  takenBack,
} from "@fathom/shared";
import {
  liveRecordsOf,
  recordsAsShown,
  withDraftsUndone,
  withLiveHeld,
  withLiveValues,
} from "./live-records.ts";
import { today } from "./today.ts";
import { type ChangesFrom } from "./person-change.ts";
import { detailKeys, managerName, notShown } from "./people-rows.ts";
import { madeOnce } from "./made-once.ts";

// Who each person reports to, live or as drafted, whoever the people shown name as a manager.
export function managersNamed(people: readonly Person[]): Map<string, string> {
  const named = new Map<string, string>();
  for (const person of people) {
    if (person.manager)
      named.set(person.manager.id, person.manager.preferredName);
    const live = person.draft?.live.managerId;
    if (typeof live === "string" && !named.has(live)) named.set(live, notShown);
  }
  return named;
}

// Everyone as they are live, without drafts: those only drafted to be added are left out, and each
// detail and column a draft changes has its live value back, with each person's manager, and their
// team, named as the manager's live team name has it.
const liveMade = madeOnce<Person[]>();

export const livePeople = (people: readonly Person[]): Person[] =>
  liveMade(people, [], () => {
    const live = ownDraftsUndone(people).map(withLiveTeamNames);
    return withManagerTeams(live, live);
  });

// Everyone with their own drafts undone, as a rejected draft is taken back, keeping what other
// records' drafts change, such as a feature team's name or their manager's team name.
const takenBackMade = madeOnce<Person[]>();

const takenBackPeople = (people: readonly Person[]): Person[] =>
  takenBackMade(people, [], () => {
    const undone = ownDraftsUndone(people);
    return withManagerTeams(
      undone,
      withDraftsUndone(people, takenBack, () => undone),
    );
  });

const liveById = (people: readonly Person[] | undefined) =>
  new Map(livePeople(people ?? []).map((one) => [one.id, one]));

// The columns that change from another day: those named, and, where values change then, every column
// that changes over time.
export const changingOnDay = (
  changing: readonly string[],
  changesValues: boolean,
  fields: readonly Pick<Field, "id" | "dated">[],
): string[] =>
  changesValues
    ? [
        ...changing,
        ...fields.filter(({ dated }) => dated === true).map(({ id }) => id),
      ]
    : [...changing];

// Changes made from a day, judged by today's people as they are live, before today's are read too,
// and from a later day by its people as they are live.
export function changesFromDay(
  day: string | undefined,
  now: string,
  todays: readonly Person[] | undefined,
  shown: readonly Person[] | undefined,
  changing: readonly string[] = ["managerId"],
): ChangesFrom | undefined {
  if (day === undefined) return undefined;
  const live = liveById(todays);
  return {
    day,
    today: live,
    lines: day > now ? liveById(shown) : live,
    changing,
  };
}

// Everyone as the Draft menu's choice shows them: as drafted, with the drafts applied, where a
// rejected draft is taken back and someone drafted to be removed is gone, or as they are live.
export const peopleAsShown = (
  people: readonly Person[],
  show: Show,
): Person[] => recordsAsShown(show, people, livePeople, takenBackPeople);

// A person's feature teams under their live names, without the drafts renaming them.
const withLiveTeamNames = (person: Person): Person =>
  person.featureTeams?.some(({ draft }) => draft !== undefined) === true
    ? {
        ...person,
        featureTeams: person.featureTeams.map(
          ({ id, name, colour, draft }) => ({
            id,
            name: draft?.live.name ?? name,
            colour,
          }),
        ),
      }
    : person;

// Each person with their own draft undone, but their team, which is their manager's.
function ownDraftsUndone(people: readonly Person[]): Person[] {
  const drafted = new Map(people.map((person) => [person.id, person.draft]));
  const named = managersNamed(people);
  const nameOf = new Map(
    people.map(({ id, preferredName }) => [id, preferredName]),
  );
  const endOf = new Map(people.map(({ id, endDate }) => [id, endDate]));
  const now = today();
  // A draft changing the coming manager has the live one back.
  const withLiveComing = (person: Person, draft: PersonDraft): Person => {
    if (!draft.changed.includes("comingFrom")) return person;
    const back: Person = { ...person };
    delete back.comingManager;
    delete back.comingFrom;
    const { comingManagerId: id, comingFrom: from } = draft.live;
    if (typeof from !== "string") return back;
    return {
      ...back,
      comingFrom: from,
      comingManager:
        typeof id === "string"
          ? { id, preferredName: managerName(people, id) }
          : null,
    };
  };
  // And the live coming Position, Has reports and values of columns that change over time, beside a
  // draft changing them.
  const withLiveComingValues = (person: Person, draft: PersonDraft): Person => {
    const back: Person = { ...person };
    const { live: was } = draft;
    if (draft.changed.includes("comingPositionFrom")) {
      delete back.comingPositionId;
      delete back.comingPositionFrom;
      if (
        typeof was.comingPositionFrom === "string" &&
        typeof was.comingPositionId === "string"
      ) {
        back.comingPositionId = was.comingPositionId;
        back.comingPositionFrom = was.comingPositionFrom;
      }
    }
    if (draft.changed.includes("comingIsManagerFrom")) {
      delete back.comingIsManager;
      delete back.comingIsManagerFrom;
      if (
        typeof was.comingIsManagerFrom === "string" &&
        typeof was.comingIsManager === "boolean"
      ) {
        back.comingIsManager = was.comingIsManager;
        back.comingIsManagerFrom = was.comingIsManagerFrom;
      }
    }
    const columns = [
      ...new Set(draft.changed.flatMap((key) => columnOfComing(key) ?? [])),
    ];
    if (columns.length === 0) return back;
    delete back.comingValues;
    delete back.comingValuesFrom;
    const from = withLiveValues(
      person.comingValuesFrom,
      columns,
      was.comingValuesFrom,
    );
    // A column holds a coming value only with its day, so none left means nothing is coming.
    return Object.keys(from).length === 0
      ? back
      : {
          ...back,
          comingValues: withLiveHeld(
            person.comingValues,
            columns,
            was.comingValues,
          ),
          comingValuesFrom: from,
        };
  };
  return liveRecordsOf(people, detailKeys).map((row): Person => {
    const draft = drafted.get(row.id);
    if (draft?.action !== "changed") return row;
    const person = withLiveComingValues(withLiveComing(row, draft), draft);
    if (!draft.changed.includes("managerId")) return person;
    const id = draft.live.managerId;
    // Whether the manager has left is sent of the drafted manager, so the live one's is worked out
    // here, from their end date, which only those who see Personal details are sent.
    const end = typeof id === "string" ? endOf.get(id) : undefined;
    const livePerson: Person = {
      ...person,
      manager:
        typeof id === "string"
          ? // Every live manager is named, if only as not shown.
            { id, preferredName: nameOf.get(id) ?? (named.get(id) as string) }
          : null,
    };
    if (leftBy({ endDate: end }, now)) livePerson.managerLeft = true;
    else delete livePerson.managerLeft;
    return livePerson;
  });
}

// Each person with the team of their manager among those given.
function withManagerTeams(
  people: readonly Person[],
  managers: readonly Person[],
): Person[] {
  const now = today();
  const byId = new Map(managers.map((person) => [person.id, person]));
  return people.map((person) =>
    person.manager === undefined || person.manager === null
      ? person
      : withManagerTeam(person, byId.get(person.manager.id), now),
  );
}

// A person with their manager's team and whether the manager has left, as the manager's row has
// them; left as they are when the manager isn't among the rows.
export function withManagerTeam(
  person: Person,
  manager: Person | undefined,
  now: string,
): Person {
  if (manager === undefined) return person;
  const withTeam = { ...person, team: manager.teamName ?? null };
  // Only readers who see Personal details see when a line starts, and whether its manager left.
  if (person.managerFrom === undefined) return withTeam;
  delete withTeam.managerLeft;
  return leftBy(manager, now) ? { ...withTeam, managerLeft: true } : withTeam;
}
