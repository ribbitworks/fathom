// SPDX-License-Identifier: Apache-2.0

// The records a Record column offers as its choices, alike on every table, from the reads each
// table's own page makes: people and planned hires from People's, the plan's records from the
// plan's, releases and schedules from the schedules', and feature teams from their own.

import {
  type Choice,
  type FeatureTeam,
  type Field,
  type LinkedTable,
  leftBy,
  linkedTableSchema,
  type List,
  type Person,
  type Project,
  type ProjectPlan,
  type ReleaseStream,
} from "@fathom/shared";
import { isPending } from "./grid-drafts.ts";
import { notYetLive } from "./draft-marks.ts";
import { madeOnce } from "./made-once.ts";
import type { Identified, IdentifiedChoice } from "./identified.ts";
import { choice } from "./lists.ts";
import { isHire, rowName } from "./people-rows.ts";
import {
  identifiedLabel,
  milestoneLabel,
  scheduledReleases,
  type TableChoices,
} from "./projects.ts";
import type { LinkableRecords } from "./added-columns.ts";
import type { GridRecord } from "./record-table.ts";

const byName = new Intl.Collator(undefined, { sensitivity: "base" });

const byLabel = <Offered extends Choice>(choices: Offered[]): Offered[] =>
  choices.sort((one, other) => byName.compare(one.label, other.label));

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
  return byLabel(
    records
      .filter((record) => !notYetLive(record.draft) && !isPending(record))
      .map((record) =>
        offer(record, record.draft?.action === "deleted" || gone(record)),
      ),
  );
}

// A person a People Record column may link to, named as their row is.
export interface PersonChoice extends Choice {
  person: Person;
}

// The people a People Record column may link a row to, by name, as the reporting columns are:
// people only, never planned hires, those who have left by today still shown where linked.
const peopleMade = madeOnce<PersonChoice[]>();

export const linkablePeople = (
  people: readonly Person[],
  lists: readonly List[],
  day: string,
): PersonChoice[] =>
  peopleMade(people, [lists, day], () =>
    linkableChoices(
      people.filter((person) => !isHire(person)),
      {
        offer: (person, retired) => ({
          ...choice(person.id, rowName(person, lists), retired),
          person,
        }),
        gone: (person) => leftBy(person, day),
      },
    ),
  );

// The planned hires a Record column may link to, named as their rows are; and, no longer offered
// but still shown where linked, each hire filled by someone shown, named as that person, whose link
// opens them.
const hiresMade = madeOnce<Choice[]>();

const noneFilled: Readonly<Record<string, string>> = {};

// Each filled planned hire, by its identifier, with the person who filled it.
export function filledHires(
  people: readonly Person[],
  filled: Readonly<Record<string, string>> = noneFilled,
): [string, Person][] {
  const byId = new Map(people.map((person) => [person.id, person]));
  return Object.entries(filled).flatMap(
    ([hireId, personId]): [string, Person][] => {
      const person = byId.get(personId);
      return person === undefined ? [] : [[hireId, person]];
    },
  );
}

export const linkableHires = (
  people: readonly Person[],
  lists: readonly List[],
  filled: Readonly<Record<string, string>> = noneFilled,
): Choice[] =>
  hiresMade(people, [lists, filled], () =>
    byLabel([
      ...linkableChoices(people.filter(isHire), {
        offer: (hire, retired) =>
          choice(hire.id, rowName(hire, lists), retired),
      }),
      ...filledHires(people, filled).map(([hireId, person]) =>
        choice(hireId, rowName(person, lists), true),
      ),
    ]),
  );

// The records a Record column on the plan may link to, named as other pickers of them are, each with
// its record, so its ID shows apart from its name, and Metrics can link to it.
const recordsMade = madeOnce<IdentifiedChoice[]>();

export const linkableRecords = (
  records: readonly (Identified & GridRecord)[],
): IdentifiedChoice[] =>
  recordsMade(records, [], () =>
    linkableChoices(records, {
      offer: (record, retired) => ({
        ...choice(record.id, identifiedLabel(record), retired),
        record,
      }),
    }),
  );

// Every project's milestones, each named with its project, as the Drafts page names them.
const milestonesMade = madeOnce<Choice[]>();

export const linkableMilestones = (projects: readonly Project[]): Choice[] =>
  milestonesMade(projects, [], () =>
    linkableChoices(
      projects.flatMap((project) =>
        project.milestones.map((milestone) => ({ ...milestone, project })),
      ),
      {
        offer: (milestone, retired) =>
          choice(
            milestone.id,
            milestoneLabel(milestone, milestone.project),
            retired,
          ),
      },
    ),
  );

// Every schedule's releases, each named with its schedule, a retired schedule's no longer offered;
// and the schedules themselves.
const releasesMade = madeOnce<Choice[]>();

export const linkableReleases = (streams: readonly ReleaseStream[]): Choice[] =>
  releasesMade(streams, [], () =>
    linkableChoices(
      scheduledReleases(streams).map(({ release, stream, name }) => ({
        ...release,
        stream,
        scheduled: name,
      })),
      {
        offer: (release, retired) =>
          choice(release.id, release.scheduled, retired),
        gone: (release) => release.stream.retired,
      },
    ),
  );

const schedulesMade = madeOnce<Choice[]>();

export const linkableSchedules = (
  streams: readonly ReleaseStream[],
): Choice[] =>
  schedulesMade(streams, [], () =>
    linkableChoices(streams, {
      offer: (stream, retired) => choice(stream.id, stream.name, retired),
      gone: (stream) => stream.retired,
    }),
  );

const teamsMade = madeOnce<Choice[]>();

export const linkableTeams = (teams: readonly FeatureTeam[]): Choice[] =>
  teamsMade(teams, [], () =>
    linkableChoices(teams, {
      offer: (team, retired) => choice(team.id, team.name, retired),
    }),
  );

// The plan's records a Record column may link to.
export type LinkedPlan = Pick<
  ProjectPlan,
  "features" | "activities" | "projects" | "proposals" | "customers"
>;

// What a page has read that a Record column's records come from, each left out until read.
export interface LinkedReads {
  people?: readonly Person[] | undefined;
  // The person each filled planned hire gave way to, by hire, read with the people.
  hiresFilled?: Readonly<Record<string, string>> | undefined;
  lists?: readonly List[] | undefined;
  plan?: LinkedPlan | undefined;
  streams?: readonly ReleaseStream[] | undefined;
  teams?: readonly FeatureTeam[] | undefined;
}

export type LinkedRead = "people" | "lists" | "plan" | "streams" | "teams";

const noPeople: Person[] = [];
const noLists: List[] = [];
const noStreams: ReleaseStream[] = [];
const noTeams: FeatureTeam[] = [];
const noPlan: LinkedPlan = {
  features: [],
  activities: [],
  projects: [],
  proposals: [],
  customers: [],
};

// What every table's records are made from, with nothing for a read not yet made.
type ReadsHeld = {
  [Read in LinkedRead]-?: NonNullable<LinkedReads[Read]>;
} & Pick<LinkedReads, "hiresFilled">;

// Each table's records, made from the reads that hold them, which the compiler checks every table
// has.
const linkedFrom: Readonly<
  Record<
    LinkedTable,
    {
      reads: readonly LinkedRead[];
      made: (reads: ReadsHeld, day: string) => readonly Choice[];
    }
  >
> = {
  people: {
    reads: ["people", "lists"],
    made: ({ people, lists }, day) => linkablePeople(people, lists, day),
  },
  planned_hires: {
    reads: ["people", "lists"],
    made: ({ people, lists, hiresFilled }) =>
      linkableHires(people, lists, hiresFilled),
  },
  features: {
    reads: ["plan"],
    made: ({ plan }) => linkableRecords(plan.features),
  },
  activities: {
    reads: ["plan"],
    made: ({ plan }) => linkableRecords(plan.activities),
  },
  projects: {
    reads: ["plan"],
    made: ({ plan }) => linkableRecords(plan.projects),
  },
  proposals: {
    reads: ["plan"],
    made: ({ plan }) => linkableRecords(plan.proposals),
  },
  customers: {
    reads: ["plan"],
    made: ({ plan }) => linkableRecords(plan.customers),
  },
  milestones: {
    reads: ["plan"],
    made: ({ plan }) => linkableMilestones(plan.projects),
  },
  releases: {
    reads: ["streams"],
    made: ({ streams }) => linkableReleases(streams),
  },
  schedules: {
    reads: ["streams"],
    made: ({ streams }) => linkableSchedules(streams),
  },
  feature_teams: {
    reads: ["teams"],
    made: ({ teams }) => linkableTeams(teams),
  },
};

// The reads a table's records are made from.
export const readsOf = (table: LinkedTable): readonly LinkedRead[] =>
  // The table is always one of the fixed linked tables.
  // eslint-disable-next-line security/detect-object-injection
  linkedFrom[table].reads;

// The tables the columns link to, in a fixed order.
export const tablesLinked = (
  fields: readonly Pick<Field, "linkedTable">[],
): LinkedTable[] =>
  linkedTableSchema.options.filter((table) =>
    fields.some(({ linkedTable }) => linkedTable === table),
  );

// The records each table offers, from what has been read.
export function linkableFrom(
  tables: readonly LinkedTable[],
  reads: LinkedReads,
  day: string,
): LinkableRecords {
  const held: ReadsHeld = {
    people: reads.people ?? noPeople,
    hiresFilled: reads.hiresFilled,
    lists: reads.lists ?? noLists,
    plan: reads.plan ?? noPlan,
    streams: reads.streams ?? noStreams,
    teams: reads.teams ?? noTeams,
  };
  return Object.fromEntries(
    // The table is always one of the fixed linked tables.
    // eslint-disable-next-line security/detect-object-injection
    tables.map((table) => [table, linkedFrom[table].made(held, day)]),
  );
}

// The tables whose records the plan's own choices hold, which planLinkable offers over the others,
// and activities too where the role sees them.
export const planOwnTables: readonly LinkedTable[] = [
  "people",
  "features",
  "projects",
  "proposals",
  "customers",
  "feature_teams",
];

// The records the plan's Record columns may link to: its own records as the page's view shows them,
// and people by name, as owners are offered, over those of the other tables. Those who have left are
// sent only where the reader's plan names them, or to a role that sees end dates.
export const planLinkable = (
  choices: Pick<
    TableChoices,
    | "features"
    | "people"
    | "projects"
    | "proposals"
    | "customers"
    | "activities"
    | "featureTeams"
  > & { linked?: LinkableRecords | undefined },
): LinkableRecords => ({
  ...choices.linked,
  feature_teams: choices.featureTeams,
  features: linkableRecords(choices.features),
  projects: linkableRecords(choices.projects),
  proposals: linkableRecords(choices.proposals),
  customers: linkableRecords(choices.customers),
  ...(choices.activities === undefined
    ? {}
    : { activities: linkableRecords(choices.activities) }),
  people: choices.people,
});
