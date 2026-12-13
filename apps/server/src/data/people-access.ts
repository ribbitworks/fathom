// SPDX-License-Identifier: Apache-2.0

// The data access layer's interface to people, planned hires and feature teams, each bound to a
// database.

import type { Database } from "@fathom/db";
import type {
  Field,
  FieldRequest,
  FeatureTeamChange,
  MemberTeamsChange,
  FeatureTeam,
  FeatureTeamRequest,
  FeatureTeams,
  DraftKind,
  HireChange,
  HireFill,
  HireRequest,
  Hires,
  MonthRange,
  OrgChart,
  PaletteColour,
  Person,
  PersonChange,
  PersonRequest,
  RowsTouched,
  TeamMonths,
} from "@fathom/shared";
import {
  hiddenRowsOf,
  recordsReads,
  rowsTouched,
  seesEmployment,
  seesField,
  type Timeline,
} from "@fathom/shared";
import { type Actor, requirePermission } from "../access.ts";
import { ForbiddenError } from "../errors.ts";
import { readPersonTimeline } from "./person-timeline-reads.ts";
import * as columnDrafts from "./column-drafts.ts";
import * as peopleData from "./people.ts";
import { readOrgChart, readOrgChartOn, setTeamColour } from "./org-chart.ts";
import * as hireData from "./hires.ts";
import * as hireReads from "./hire-reads.ts";
import * as fills from "./fills.ts";
import { discardWithTakingBack } from "./private-discards.ts";
import * as featureTeamData from "./feature-teams.ts";
import { readFeatureTeams } from "./feature-team-reads.ts";
import { namesFillerAbovePersonal } from "./feature-team-sight.ts";
import { changeMemberTeams } from "./feature-team-month-cells.ts";
import { readTeamMonths } from "./team-months.ts";
import { recordPersonalView } from "./history.ts";
import { type ChangeSetId, recordsChangedIn, type Saved } from "./changes.ts";
import { readTimeZone, readToday } from "./settings.ts";
import { seenPeople, seenPeopleColumns, seenPeoplePage } from "./page-reads.ts";
import type { PeopleRead } from "./people-table-reads.ts";
import { columnEditor } from "./column-state.ts";
import { discardAtOnce } from "./discard-at-once.ts";

export interface PeopleAccess {
  // Everyone the actor may see, with the columns whose values they may see, today or on another
  // day. Reading anyone's Personal details, or another day, is recorded in the access history.
  read(
    actor: Actor,
    on?: string,
  ): Promise<{
    people: Person[];
    fields: Field[];
    order: string[];
    positionHidden?: true;
    hiresFilled?: Record<string, string>;
    hiddenRows?: number;
  }>;
  // Today's reporting lines as approved, with General details only, each person's draft of their
  // manager and team name beside, and the chart as drafts make it, as the reader may see them.
  // Telling anyone that a manager has left, or showing them a draft's Personal details, such as
  // its manager, its dates, or someone it adds, is recorded in the access history.
  readOrgChart(
    actor: Actor,
    asked?: { on?: string | undefined; departed?: boolean },
  ): Promise<OrgChart>;
  // A person's timeline, for a role that sees start and end dates; reading it is recorded in the
  // access history, as it holds Personal details.
  readTimeline(actor: Actor, personId: string): Promise<Timeline>;
  // The added columns as their drafts make them, and their order, as the actor may see them, with
  // none of anyone's values.
  readColumns(actor: Actor): Promise<{ fields: Field[]; order: string[] }>;
  // Sets the colour of a manager's named team, or removes it, at once rather than as a draft.
  setTeamColour(
    actor: Actor,
    managerId: string,
    colour: PaletteColour | null,
  ): Promise<void>;
  // Changes to people are drafts, which reach the live people once approved.
  create(
    actor: Actor,
    requests: readonly PersonRequest[],
  ): Promise<Saved<string[]>>;
  update(actor: Actor, id: string, change: PersonChange): Promise<ChangeSetId>;
  delete(actor: Actor, id: string): Promise<ChangeSetId>;
  discardDraft(actor: Actor, id: string): Promise<ChangeSetId>;
  // Sends a rejected draft for approval again, unchanged.
  resubmitDraft(actor: Actor, id: string): Promise<ChangeSetId>;
  savedRows: SavedRows<Person>;
  createField(actor: Actor, request: FieldRequest): Promise<Saved<Field>>;
  updateField(
    actor: Actor,
    id: string,
    request: FieldRequest,
  ): Promise<Saved<Field>>;
  deleteField(actor: Actor, id: string): Promise<ChangeSetId>;
  // Discards a draft of a column, or sends a rejected one for approval again.
  discardColumnDraft(actor: Actor, id: string): Promise<ChangeSetId>;
  resubmitColumnDraft(actor: Actor, id: string): Promise<ChangeSetId>;
}

// Every change to planned hires is a draft, which reaches the live hires once approved. Reading the
// whole hiring plan is recorded in the access history, as is reading placeholders whose position or
// state is more sensitive than General.
export interface HireAccess {
  read(actor: Actor): Promise<Hires>;
  create(
    actor: Actor,
    requests: readonly HireRequest[],
  ): Promise<Saved<string[]>>;
  update(actor: Actor, id: string, change: HireChange): Promise<ChangeSetId>;
  delete(actor: Actor, id: string): Promise<ChangeSetId>;
  discardDraft(actor: Actor, id: string): Promise<ChangeSetId>;
  resubmitDraft(actor: Actor, id: string): Promise<ChangeSetId>;
  fill(actor: Actor, id: string, fill: HireFill): Promise<ChangeSetId>;
  // With People's rows a save touched, since planned hires are shown there.
  savedRows: SavedRows<Person>;
}

// A save's answer: its change set, with the table's rows it touched as the actor now sees them.
type SavedRows<Row> = (
  actor: Actor,
  changeSetId: string | null,
  saved: readonly string[],
) => Promise<{ changeSetId: ChangeSetId; rows: RowsTouched<Row> }>;

export interface FeatureTeamAccess {
  read(actor: Actor, on?: string): Promise<FeatureTeams>;
  readMonths(actor: Actor, range: MonthRange): Promise<TeamMonths>;
  create(actor: Actor, request: FeatureTeamRequest): Promise<Saved<string>>;
  update(
    actor: Actor,
    id: string,
    change: FeatureTeamChange,
  ): Promise<ChangeSetId>;
  // Changes the teams someone is on from a day, drafted on each team.
  changeMemberTeams(
    actor: Actor,
    personId: string,
    change: MemberTeamsChange,
  ): Promise<ChangeSetId>;
  delete(actor: Actor, id: string): Promise<ChangeSetId>;
  discardDraft(actor: Actor, id: string): Promise<ChangeSetId>;
  resubmitDraft(actor: Actor, id: string): Promise<ChangeSetId>;
  // With the teams' rows a save touched.
  savedRows: SavedRows<FeatureTeam>;
  setColour(
    actor: Actor,
    id: string,
    colour: PaletteColour | null,
  ): Promise<void>;
}

// What reading these feature teams, today or on another day, shows. Seeing the days members join or
// leave is recorded while their class is above General: those a draft gives, and those a reader who
// sees them can tell from teams on a chosen day, or from the month a team disbands.
const teamViewsOf = (
  actor: Actor,
  teams: readonly FeatureTeam[],
  on?: string,
) => ({
  personal:
    (recordsReads(actor.dataClasses.featureTeamDates) &&
      (on === undefined
        ? teams.some(
            ({ draft, disbandedFrom }) =>
              draft?.days !== undefined ||
              draft?.leadDay !== undefined ||
              disbandedFrom !== undefined,
          )
        : seesField(actor, "featureTeamDates"))) ||
    namesFillerAbovePersonal(actor, teams),
  hiringPlan: false,
  reorganizations: false,
});

// The feature teams as the actor sees them, today or on another day, recording what they show.
async function teamsViewed(database: Database, actor: Actor, on?: string) {
  const read = await readFeatureTeams(database, actor, on);
  await recordViews(database, actor, teamViewsOf(actor, read.teams, on));
  return read;
}

export function createFeatureTeamAccess(database: Database): FeatureTeamAccess {
  return {
    read: async (actor, on) => teamsViewed(database, actor, on),
    readMonths: async (actor, range) => {
      const read = await readTeamMonths(database, actor, range);
      const thisMonth = (await readToday(database)).slice(0, 7);
      // Rows and shaded months follow employment dates, in their classes; later months' managers
      // are planned reorganizations.
      await recordViews(database, actor, {
        personal: true,
        hiringPlan: false,
        reorganizations:
          read.people.some(({ managers }) => managers !== undefined) &&
          read.months.some((month) => month > thisMonth),
      });
      return read;
    },
    create: async (actor, request) => {
      const { id, changeSetId } = await featureTeamData.createFeatureTeam(
        database,
        actor,
        request,
      );
      return { result: id, changeSetId };
    },
    update: async (actor, id, change) =>
      featureTeamData.updateFeatureTeam(database, actor, id, change),
    changeMemberTeams: async (actor, personId, change) =>
      changeMemberTeams(database, actor, personId, change),
    delete: async (actor, id) =>
      featureTeamData.deleteFeatureTeam(database, actor, id),
    discardDraft: async (actor, id) =>
      discardAtOnce(database, actor, (transactor) =>
        featureTeamData.discardFeatureTeamDraft(transactor, actor, id),
      ),
    resubmitDraft: async (actor, id) =>
      featureTeamData.resubmitFeatureTeamDraft(database, actor, id),
    savedRows: savedRowsOf(database, ["feature-team"], async (actor) => {
      const { teams } = await readFeatureTeams(database, actor);
      return {
        rows: teams,
        recordSent: async (sent) =>
          recordViews(database, actor, teamViewsOf(actor, sent)),
      };
    }),
    setColour: async (actor, id, colour) => {
      featureTeamData.requireChanging(actor);
      await featureTeamData.setFeatureTeamColour(database, id, colour);
    },
  };
}

export function createHireAccess(database: Database): HireAccess {
  return {
    read: async (actor) => {
      const { includedPersonal, ...read } = await hireReads.readHires(
        database,
        actor,
      );
      const hiringPlan = read.wholePlan && read.hires.length > 0;
      // The whole plan's view covers its Personal details.
      await recordViews(database, actor, {
        personal: !hiringPlan && includedPersonal,
        hiringPlan,
        reorganizations: false,
      });
      return read;
    },
    create: async (actor, requests) => {
      const { ids, changeSetId } = await hireData.createHires(
        database,
        actor,
        requests,
      );
      return { result: ids, changeSetId };
    },
    update: async (actor, id, change) =>
      hireData.updateHire(database, actor, id, change),
    delete: async (actor, id) => hireData.deleteHire(database, actor, id),
    discardDraft: async (actor, id) =>
      discardWithTakingBack(database, actor, { kind: "planned-hire", id }, () =>
        discardAtOnce(database, actor, (transactor) =>
          fills.discardDraft(transactor, actor, { kind: "planned-hire", id }),
        ),
      ),
    resubmitDraft: async (actor, id) =>
      fills.resubmitDraft(database, actor, { kind: "planned-hire", id }),
    fill: async (actor, id, fill) => fills.fillHire(database, actor, id, fill),
    savedRows: savedPeople(database),
  };
}

// People's rows as the actor sees them, today or on another day, recording any view of Personal
// details or of the whole hiring plan.
async function peopleViewed<Read extends PeopleRead>(
  database: Database,
  actor: Actor,
  reading: Promise<Read>,
) {
  const read = await reading;
  await recordViews(
    database,
    actor,
    read.viewsOf(read.people, read.hiresFilled),
  );
  return read;
}

// Records that the actor saw Personal details, or the whole hiring plan, where they did.
async function recordViews(
  database: Database,
  actor: Actor,
  seen: {
    personal: boolean;
    hiringPlan: boolean;
    reorganizations: boolean;
    plannedValues?: boolean;
  },
) {
  if (
    !seen.personal &&
    !seen.hiringPlan &&
    !seen.reorganizations &&
    seen.plannedValues !== true
  ) {
    return;
  }
  const timeZone = await readTimeZone(database);
  if (seen.personal) {
    await recordPersonalView(database, actor.user.id, timeZone);
  }
  if (seen.hiringPlan) {
    await recordPersonalView(
      database,
      actor.user.id,
      timeZone,
      "hiring-plan-viewed",
    );
  }
  if (seen.reorganizations) {
    await recordPersonalView(
      database,
      actor.user.id,
      timeZone,
      "reorganizations-viewed",
    );
  }
  if (seen.plannedValues === true) {
    await recordPersonalView(
      database,
      actor.user.id,
      timeZone,
      "planned-values-viewed",
    );
  }
}

// A save's change set, with the rows of the records saved and of those of the kinds given the change
// set changed, such as a fill's, and the rows showing one of them, read as the table is.
const savedRowsOf =
  <Row extends { id: string }>(
    database: Database,
    kinds: readonly DraftKind[],
    // The table's rows, and how to record the rows the answer sends, as reads are recorded by what
    // they send.
    read: (actor: Actor) => Promise<{
      rows: readonly Row[];
      recordSent: (sent: readonly Row[]) => Promise<void>;
    }>,
    shows: (row: Row) => readonly string[] = () => [],
  ): SavedRows<Row> =>
  async (actor, changeSetId, saved) => {
    const changed = await recordsChangedIn(database, changeSetId, kinds);
    const { rows, recordSent } = await read(actor);
    const touched = rowsTouched(rows, [...saved, ...changed], shows);
    await recordSent(touched.changed);
    return { changeSetId, rows: touched };
  };

// People's rows, with those naming a person or planned hire saved as their manager, whose name and
// team they show.
// The answer sends no hire's filler, which only the whole table's read does.
const savedPeople = (database: Database) =>
  savedRowsOf<Person>(
    database,
    ["person", "planned-hire"],
    async (actor) => {
      const read = await seenPeople(database, actor);
      return {
        rows: read.people,
        recordSent: async (sent) =>
          recordViews(database, actor, read.viewsOf(sent)),
      };
    },
    (row) => (row.manager ? [row.manager.id] : []),
  );

export function createPeopleAccess(database: Database): PeopleAccess {
  return {
    readColumns: async (actor) => seenPeopleColumns(database, actor),
    read: async (actor, on) => {
      const read = await peopleViewed(
        database,
        actor,
        seenPeoplePage(database, actor, on),
      );
      return {
        people: read.people,
        fields: read.fields,
        order: read.order,
        ...(read.positionHidden ? { positionHidden: true as const } : {}),
        ...hiddenRowsOf(read.hiddenRows),
        ...(read.hiresFilled === undefined
          ? {}
          : { hiresFilled: read.hiresFilled }),
      };
    },
    readTimeline: async (actor, personId) => {
      requirePermission(actor, "people:view");
      if (!seesEmployment(actor)) throw new ForbiddenError();
      const {
        timeline,
        includedHiringPlan,
        includedReorganizations,
        includedPlannedValues,
      } = await readPersonTimeline(database, actor, personId);
      await recordViews(database, actor, {
        personal: true,
        hiringPlan: includedHiringPlan,
        reorganizations: includedReorganizations,
        plannedValues: includedPlannedValues,
      });
      return timeline;
    },
    readOrgChart: async (actor, { on, departed = false } = {}) => {
      requirePermission(actor, "people:view");
      const {
        includedPersonal,
        includedHiringPlan,
        includedReorganizations,
        includedPlannedValues,
        ...chart
      } = await (on === undefined
        ? readOrgChart(database, actor, { departed })
        : readOrgChartOn(database, actor, on, departed));
      await recordViews(database, actor, {
        personal: includedPersonal,
        hiringPlan: includedHiringPlan,
        reorganizations: includedReorganizations,
        plannedValues: includedPlannedValues,
      });
      return chart;
    },
    setTeamColour: async (actor, managerId, colour) => {
      requirePermission(actor, "people:edit");
      await setTeamColour(database, managerId, colour);
    },
    create: async (actor, requests) => {
      const { ids, changeSetId } = await peopleData.createPeople(
        database,
        actor,
        requests,
      );
      return { result: ids, changeSetId };
    },
    update: async (actor, id, change) =>
      peopleData.updatePerson(database, actor, id, change),
    delete: async (actor, id) => peopleData.deletePerson(database, actor, id),
    discardDraft: async (actor, id) =>
      discardWithTakingBack(database, actor, { kind: "person", id }, () =>
        discardAtOnce(database, actor, (transactor) =>
          fills.discardDraft(transactor, actor, { kind: "person", id }),
        ),
      ),
    resubmitDraft: async (actor, id) =>
      fills.resubmitDraft(database, actor, { kind: "person", id }),
    savedRows: savedPeople(database),
    createField: async (actor, request) => {
      columnEditor(actor, "people");
      return columnDrafts.createField(database, actor, request);
    },
    updateField: async (actor, id, request) => {
      columnEditor(actor, "people");
      return columnDrafts.updateField(database, actor, id, request);
    },
    deleteField: async (actor, id) => {
      columnEditor(actor, "people");
      return columnDrafts.deleteField(database, actor, id);
    },
    discardColumnDraft: async (actor, id) => {
      const maker = columnEditor(actor, "people");
      return discardAtOnce(database, maker, (transactor) =>
        columnDrafts.discardColumnDraft(transactor, maker, { id }),
      );
    },
    resubmitColumnDraft: async (actor, id) =>
      columnDrafts.resubmitColumnDraft(
        database,
        columnEditor(actor, "people"),
        { id },
      ),
  };
}
