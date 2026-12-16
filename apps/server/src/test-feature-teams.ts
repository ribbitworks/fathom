// SPDX-License-Identifier: Apache-2.0

// Shared setup for the feature team integration tests: a test app with the users they act as, a
// fixed clock, and helpers that draft, approve and read teams through the routes.

import { accessHistory, featureTeamLeads, featureTeams } from "@fathom/db";
import {
  type ChangeHistory,
  type FeatureTeam,
  type FeatureTeams,
  startingRoles,
} from "@fathom/shared";
import { and, asc, eq } from "drizzle-orm";
import { vi } from "vitest";
import { readToday } from "./data/settings.ts";
import {
  allocatedOnTeam,
  type Assignee,
  approvedPerson,
  generalApprover,
  generalReader,
  ok,
  rejectedInPlace,
  sender,
  startTestApp,
  type TestApp,
  testPosition,
  unique,
  type User,
} from "./test-app.ts";

// The server takes today's date from the clock, so the tests fix it, to give the same days on every
// run, however long the run takes.
vi.useFakeTimers({ toFake: ["Date"] });
vi.setSystemTime(new Date("2026-06-15T12:00:00.000Z"));

export let test: TestApp;
// A Workforce Administrator, who edits feature teams and people, and sees Personal details.
export let editor: User;
// An Engineering Director, who approves feature teams and sees Personal details.
export let approver: User;
// A Feature Lead, who edits feature teams but does not see Personal details.
export let proposer: User;
// A Feature Lead given Personal details, which choosing another day needs, but not changing them.
export let datedProposer: User;
// An Approver of feature teams who does not see Personal details.
export let approverWithoutPersonal: User;
// A reader who sees people and feature teams, but not Personal details.
export let planner: User;
// Sees feature teams and has Personal details, but does not see people.
export let chartOnly: User;
export let today: string;

export async function startFeatureTeamTests(): Promise<void> {
  test = await startTestApp();
  editor = await test.signedIn("workforce-administrator");
  approver = await test.signedIn("engineering-director");
  proposer = await test.signedIn("feature-lead");
  datedProposer = await test.signedIn([
    ...startingRoles["feature-lead"].permissions,
    "personal:view",
  ]);
  approverWithoutPersonal = await test.signedIn(generalApprover);
  planner = await test.signedIn(generalReader);
  chartOnly = await test.signedIn(["feature-teams:view", "personal:view"]);
  today = await readToday(test.connection);
}

export async function closeFeatureTeamTests(): Promise<void> {
  await test.close();
  vi.useRealTimers();
}

export const send = sender(() => test);

export const approve = (id: string, who = approver) =>
  send(who, "POST", "/api/drafts/approval", { featureTeams: [id] });

export async function approved(id: string, who = approver) {
  await ok(await approve(id, who));
}

export const reject = (
  id: string,
  who = approver,
  reason = "Fictional reason",
) => send(who, "POST", "/api/drafts/rejection", { featureTeams: [id], reason });

// Rejects a team's draft where it stands, as one whose makers are deactivated is: what Resubmit sends again.
export const rejectedWhereItStands = (id: string) =>
  rejectedInPlace(test, { type: "feature-team", id }, "Fictional reason");

// A fictional person, approved so they are live, started in 2020 unless told otherwise.
export const person = (details: object = {}) =>
  approvedPerson(
    test,
    editor.cookie,
    async (id) => {
      await ok(
        await send(approver, "POST", "/api/drafts/approval", { people: [id] }),
      );
    },
    details,
  );

// A fictional planned hire, approved so it is live, named uniquely and expected in March 2026, before
// today, unless told otherwise.
export async function plannedHire(details: object = {}): Promise<string> {
  const { ids } = await ok<{ ids: string[] }>(
    await send(editor, "POST", "/api/planned-hires", {
      hires: [
        {
          name: unique("Fictional Planned Hire"),
          positionId: testPosition,
          targetDate: "2026-03-15",
          ...details,
        },
      ],
    }),
    201,
  );
  const id = String(ids[0]);
  await ok(
    await send(approver, "POST", "/api/drafts/approval", {
      plannedHires: [id],
    }),
  );
  return id;
}

// Changes someone's details, approved, such as giving them an end date so they have left once it
// passes.
export async function personChanged(
  id: string,
  details: object,
): Promise<void> {
  await ok(await send(editor, "PATCH", `/api/people/${id}`, details));
  await ok(
    await send(approver, "POST", "/api/drafts/approval", { people: [id] }),
  );
}

export const endDated = (id: string, endDate: string) =>
  personChanged(id, { endDate });

// Access history records of an action, for one person, by one user.
export const accessRecords = async (
  action: "personal-viewed" | "personal-changed",
  actorId: string,
  subjectId?: string,
) =>
  test.connection
    .select({ id: accessHistory.id })
    .from(accessHistory)
    .where(
      and(
        eq(accessHistory.actorId, actorId),
        eq(accessHistory.action, action),
        subjectId === undefined
          ? undefined
          : eq(accessHistory.subjectId, subjectId),
      ),
    );

export const create = (
  body: object,
  who = editor,
  options?: { publish?: boolean },
) => send(who, "POST", "/api/feature-teams", body, options);

// Drafts a team, named uniquely unless told otherwise, and returns its identifier and change set.
export async function drafted(
  body: object = {},
  who = editor,
  options?: { publish?: boolean },
): Promise<{ id: string; changeSetId: string }> {
  return ok(
    await create(
      { name: unique("Fictional Feature Team"), ...body },
      who,
      options,
    ),
    201,
  );
}

// A team drafted and approved, so it is live.
export async function liveTeam(body: object = {}): Promise<string> {
  const { id } = await drafted(body);
  await approved(id);
  return id;
}

export const change = (
  id: string,
  body: object,
  who = editor,
  options?: { publish?: boolean },
) => send(who, "PATCH", `/api/feature-teams/${id}`, body, options);

export async function changed(id: string, body: object, who = editor) {
  return (await ok<{ changeSetId: string | null }>(await change(id, body, who)))
    .changeSetId;
}

export const remove = (
  id: string,
  who = editor,
  options?: { publish?: boolean },
) => send(who, "DELETE", `/api/feature-teams/${id}`, undefined, options);

export const discard = (id: string, who = editor) =>
  send(who, "DELETE", `/api/feature-teams/${id}/draft`);

export const resubmit = (id: string, who = editor) =>
  send(who, "DELETE", `/api/feature-teams/${id}/draft/rejection`);

export async function teamsSeen(who = editor): Promise<FeatureTeam[]> {
  return (await ok<FeatureTeams>(await send(who, "GET", "/api/feature-teams")))
    .teams;
}

export async function teamSeen(
  id: string,
  who = editor,
): Promise<FeatureTeam | undefined> {
  return (await teamsSeen(who)).find((team) => team.id === id);
}

// Moves the days leads take over to another class, as the Engineering Director may.
export async function moveTeamDates(dataClass: string): Promise<void> {
  await ok(
    await send(approver, "PUT", "/api/data-classes/featureTeamDates", {
      dataClass,
    }),
  );
}

export async function liveRow(id: string) {
  const [row] = await test.connection
    .select()
    .from(featureTeams)
    .where(eq(featureTeams.id, id));
  return row;
}

// A team's lead records, each naming a person, a planned hire, or neither.
export const leads = (id: string) =>
  test.connection
    .select({
      leadId: featureTeamLeads.leadId,
      leadPlannedHireId: featureTeamLeads.leadPlannedHireId,
      fromDate: featureTeamLeads.fromDate,
    })
    .from(featureTeamLeads)
    .where(eq(featureTeamLeads.teamId, id))
    .orderBy(asc(featureTeamLeads.fromDate));

// Puts someone or a planned hire on a team from the month of a day, today unless told otherwise,
// through one of its features unless told otherwise, as allocatedOnTeam does.
export const onTeam = (
  teamId: string,
  assignee: Assignee,
  {
    from = today,
    until,
    through,
  }: { from?: string; until?: string; through?: "feature" | "activity" } = {},
): Promise<void> =>
  allocatedOnTeam(test.connection, teamId, assignee, {
    from,
    ...(until === undefined ? {} : { until }),
    ...(through === undefined ? {} : { through }),
  });

// Puts each person on a team from the month of a day, today unless told otherwise.
export async function onTeamFrom(
  teamId: string,
  personIds: readonly string[],
  from = today,
): Promise<void> {
  for (const personId of personIds)
    await onTeam(teamId, { personId }, { from });
}

// Records a planned hire leading a team from a day, straight into its table.
export async function hireLeading(
  teamId: string,
  plannedHireId: string,
  fromDate = today,
): Promise<void> {
  await test.connection
    .insert(featureTeamLeads)
    .values({ teamId, leadPlannedHireId: plannedHireId, fromDate });
}

// Records a person leading a team from a day, or no one when null, straight into its table, as
// hireLeading does, to give a planned hire's lead a lead before it.
export async function personLeading(
  teamId: string,
  leadId: string | null,
  fromDate: string,
): Promise<void> {
  await test.connection
    .insert(featureTeamLeads)
    .values({ teamId, leadId, fromDate });
}

export const sorted = (...ids: string[]) => [...ids].sort();

// A day leads take over on, long after today.
export const later = "2099-02-01";

// A fictional person, with the name they are known by.
export const named = async () => {
  const preferredName = unique("Fictional Person");
  return { preferredName, id: await person({ preferredName }) };
};

// What a reader is told of a team's lead, across its whole history.
export const historyOf = async (team: string, who: User) =>
  (await ok<ChangeHistory>(await send(who, "GET", "/api/changes"))).entries
    .flatMap(({ records }) => records)
    .filter((record) => record.kind === "feature-team" && record.name === team)
    .flatMap(({ action, fields }) => (action === "created" ? [] : fields))
    .filter(({ field }) => field === "leadId");
