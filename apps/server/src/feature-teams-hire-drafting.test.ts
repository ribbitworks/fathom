// SPDX-License-Identifier: Apache-2.0

// Integration tests for drafting planned hires as feature teams' leads through drafts and approval,
// the days they may lead from, and which roles may do it.

import { plannedHires } from "@fathom/db";
import {
  type ChangeHistory,
  defaultClasses,
  seesEmployment,
  seesHiringPlan,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, type User } from "./test-app.ts";
import {
  test,
  editor,
  approver,
  chartOnly,
  planner,
  proposer,
  startFeatureTeamTests,
  closeFeatureTeamTests,
  send,
  approve,
  approved,
  reject,
  person,
  plannedHire,
  create,
  drafted,
  liveTeam,
  change,
  changed,
  teamSeen,
  leads,
  accessRecords,
  today,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

const approveHire = (id: string) =>
  send(approver, "POST", "/api/drafts/approval", { plannedHires: [id] });

describe("drafting a planned hire as a team's lead", () => {
  it("leads a team once its draft is approved, named by its placeholder name", async () => {
    // Given a planned hire with a name, and one with none
    const named = await plannedHire({ name: "Fictional Named Hire" });
    const unnamed = await plannedHire({
      name: null,
      requisition: "REQ-FICTIONAL-71",
    });

    // When a team is drafted with the named one leading it, and approved, and another the unnamed
    const { id } = await drafted({ leadId: named });
    await approved(id);
    const other = await liveTeam({ leadId: unnamed });

    // Then its lead is kept by planned hire, and every reader sees it
    expect(await leads(id)).toEqual([
      { leadId: null, leadPlannedHireId: named, fromDate: today },
    ]);
    for (const reader of [editor, planner, chartOnly]) {
      const team = await teamSeen(id, reader);
      expect(team?.leadId).toBe(named);
      expect(team?.names).toMatchObject({ [named]: "Fictional Named Hire" });
      expect((await teamSeen(other, reader))?.names).toMatchObject({
        [unnamed]: "Fictional Engineer, REQ-FICTIONAL-71",
      });
    }
  });

  it("replaces a person leading the team with the planned hire approved", async () => {
    const lead = await person();
    const hire = await plannedHire();
    const id = await liveTeam({ leadId: lead });

    await changed(id, { leadId: hire, from: "2026-07-01" });
    await approved(id);

    expect((await leads(id)).at(-1)).toEqual({
      leadId: null,
      leadPlannedHireId: hire,
      fromDate: "2026-07-01",
    });
  });

  it("is refused from today before the month it's expected", async () => {
    const hire = await plannedHire({ targetDate: "2099-03-15" });

    const response = await create({ name: "Fictional Early", leadId: hire });

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(
      "This planned hire is expected in Mar 2099. Choose a day from then on.",
    );
  });

  it("is refused from today on a live team before the month it's expected", async () => {
    const hire = await plannedHire({ targetDate: "2099-03-15" });
    const id = await liveTeam();

    const response = await change(id, { leadId: hire });

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(
      "This planned hire is expected in Mar 2099. Choose a day from then on.",
    );
  });

  it("leads from today once the month it's expected has come", async () => {
    const hire = await plannedHire({ targetDate: "2026-03-15" });
    const id = await liveTeam();

    await changed(id, { leadId: hire });
    await approved(id);

    expect((await leads(id)).at(-1)).toEqual({
      leadId: null,
      leadPlannedHireId: hire,
      fromDate: today,
    });
  });

  it("leads from a day chosen by a role without Personal details, shown to every reader", async () => {
    // Given a planned hire expected in September, and a Feature Lead, who doesn't see Personal details
    const hire = await plannedHire({ targetDate: "2027-09-15" });
    const id = await liveTeam();

    // When the Feature Lead makes it lead from a day in September
    await changed(id, { leadId: hire, from: "2027-09-01" }, proposer);

    // Then the day is held as General, shown to a reader without Personal details
    expect((await teamSeen(id, planner))?.draft?.hireLeadDay).toBe(
      "2027-09-01",
    );
    // A planned hire is no person, so its day is no one's Personal details in the access history.
    expect(await accessRecords("personal-changed", editor.id, hire)).toEqual(
      [],
    );
  });

  it("leads from an earlier day chosen by a role without Personal details", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();

    await changed(id, { leadId: hire, from: "2026-04-01" }, proposer);

    expect((await teamSeen(id, planner))?.draft?.hireLeadDay).toBe(
      "2026-04-01",
    );
  });

  it("still refuses a role without Personal details another day for a person", async () => {
    const lead = await person();
    const id = await liveTeam();

    const response = await change(
      id,
      { leadId: lead, from: "2027-09-01" },
      proposer,
    );

    expect(response.statusCode).toBe(403);
  });
});

describe("a planned hire's day in a change that dates a person", () => {
  // The fields of a change set's team record a reader is shown.
  async function fieldsSeen(changeSetId: string | null, who: User) {
    const { entries } = await ok<ChangeHistory>(
      await send(who, "GET", "/api/changes"),
    );
    return (
      entries
        .find((entry) => entry.id === changeSetId)
        ?.records.find((record) => record.kind === "feature-team")
        ?.fields.map(({ field }) => field) ?? []
    );
  }

  it("is refused to a role without Personal details making a planned hire take over from a person as the lead", async () => {
    const lead = await person();
    const hire = await plannedHire();
    const id = await liveTeam({ leadId: lead });

    const response = await change(
      id,
      { leadId: hire, from: "2027-09-01" },
      proposer,
    );

    expect(response.statusCode).toBe(403);
  });

  it("holds the day a planned hire takes over from a person as the lead with people's", async () => {
    const lead = await person();
    const hire = await plannedHire();
    const id = await liveTeam({ leadId: lead });

    const changeSetId = await changed(id, {
      leadId: hire,
      from: "2027-09-01",
    });

    expect((await teamSeen(id, planner))?.draft).toBeUndefined();
    expect(await fieldsSeen(changeSetId, planner)).toEqual([]);
  });

  it("is refused to a role without Personal details changing a drafted planned hire lead while a person leads live", async () => {
    // Given a team a person leads live, whose draft makes a planned hire its lead
    const lead = await person();
    const first = await plannedHire();
    const second = await plannedHire();
    const id = await liveTeam({ leadId: lead });
    await changed(id, { leadId: first });

    // When a role without Personal details makes another planned hire its lead from a later day
    const response = await change(
      id,
      { leadId: second, from: "2027-09-01" },
      proposer,
    );

    // Then it is refused, since the day is the day the person stops leading
    expect(response.statusCode).toBe(403);
  });
});

describe("a planned hire's past day, put back or sent again", () => {
  it("is undone by a role without the right to change Feature team dates", async () => {
    // Given a role without Personal details that made a planned hire lead from April, then moved it to May
    const hire = await plannedHire();
    const id = await liveTeam();
    await changed(id, { leadId: hire, from: "2026-04-01" }, proposer);
    const moved = await changed(
      id,
      { leadId: hire, from: "2026-05-01" },
      proposer,
    );

    // When it undoes the move
    await ok(await send(proposer, "POST", `/api/undo/${String(moved)}`));

    // Then the April day is back
    expect((await teamSeen(id, planner))?.draft?.hireLeadDay).toBe(
      "2026-04-01",
    );
  });

  it("is sent again by a role without the right to change Feature team dates", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();
    await changed(id, { leadId: hire, from: "2026-04-01" }, proposer);
    await ok(await reject(id));

    await ok(
      await send(proposer, "POST", "/api/unpublished/publish", {
        drafts: { featureTeams: [id] },
      }),
    );

    expect((await teamSeen(id, planner))?.draft?.state).toBe("waiting");
  });
});

describe("a planned hire as a team's lead, refused", () => {
  it("is refused on approval once its Expected month moves after the day it leads from", async () => {
    // Given a team's draft making a planned hire its lead from July 2027
    const hire = await plannedHire({ name: "Fictional Moved Hire" });
    const id = await liveTeam();
    await changed(id, { leadId: hire, from: "2027-07-01" });

    // When its target date moves to September 2027, and the team's draft is approved
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${hire}`, {
        targetDate: "2027-09-15",
      }),
    );
    await ok(await approveHire(hire));
    const response = await approve(id);

    // Then the approval is refused, naming the month, not the target date
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toMatch(
      /^Fictional Moved Hire's day in the draft of .+ is now before Sep 2027, the month Fictional Moved Hire is expected; reject the draft so it can be changed$/,
    );
  });

  it("is refused on approval from today once its Expected month moves after today", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();
    await changed(id, { leadId: hire });

    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${hire}`, {
        targetDate: "2027-09-15",
      }),
    );
    await ok(await approveHire(hire));
    const response = await approve(id);

    expect(response.statusCode).toBe(400);
  });

  it("is refused once a draft removes it, though not yet published", async () => {
    const hire = await plannedHire();
    const id = await liveTeam();
    await ok(
      await send(editor, "DELETE", `/api/planned-hires/${hire}`, undefined, {
        publish: false,
      }),
    );

    const response = await change(id, { leadId: hire }, editor, {
      publish: false,
    });

    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toBe(
      "This planned hire is drafted to be removed, so it can't lead a team.",
    );
  });

  it("leads once its removal is rejected, as it stays", async () => {
    // Given a live planned hire whose removal an Approver rejected
    const hire = await plannedHire();
    await ok(await send(editor, "DELETE", `/api/planned-hires/${hire}`));
    await ok(
      await send(approver, "POST", "/api/drafts/rejection", {
        plannedHires: [hire],
        reason: "Fictional reason",
      }),
    );
    const id = await liveTeam();

    // When it is made the team's lead
    const response = await change(id, { leadId: hire });

    // Then it is drafted
    expect(response.statusCode).toBe(200);
  });

  it("leads while a draft changes something else about it", async () => {
    const hire = await plannedHire();
    await ok(
      await send(editor, "PATCH", `/api/planned-hires/${hire}`, {
        targetDate: "2026-04-15",
      }),
    );
    const id = await liveTeam();

    await changed(id, { leadId: hire });

    expect((await teamSeen(id))?.leadId).toBe(hire);
  });
});

describe("who may make a planned hire a team's lead", () => {
  const changingTeams = new Set([
    "feature-lead",
    "engineering-manager",
    "engineering-director",
    "workforce-administrator",
  ]);

  it.each(Object.keys(startingRoles).map((role) => [role]))(
    "allows or refuses the %s",
    async (role) => {
      const hire = await plannedHire();
      const who = await test.signedIn(role as keyof typeof startingRoles);

      const response = await create(
        { name: `Fictional Team of ${role}`, leadId: hire },
        who,
      );

      expect(response.statusCode).toBe(changingTeams.has(role) ? 201 : 403);
    },
  );
});

describe("refusing a planned hire that can't lead to each starting role", () => {
  const changingTeams = [
    "feature-lead",
    "engineering-manager",
    "engineering-director",
    "workforce-administrator",
  ] as const;

  it.each(changingTeams.map((role) => [role]))(
    "names the fill to the %s only where the role sees it",
    async (role) => {
      // Given a planned hire filled by someone
      const hire = await plannedHire();
      await test.connection
        .update(plannedHires)
        .set({ filledBy: await person() })
        .where(eq(plannedHires.id, hire));
      const who = await test.signedIn(role);

      // When the role makes it a team's lead
      const response = await create(
        { name: `Fictional Team Filled for ${role}`, leadId: hire },
        who,
      );

      // Then only a role that sees Personal details is told it was filled
      const seesFill = seesEmployment({
        // The key is one of the starting roles' own.
        // eslint-disable-next-line security/detect-object-injection
        permissions: withImplied(startingRoles[role].permissions),
        dataClasses: defaultClasses,
      });
      expect(response.statusCode).toBe(400);
      expect(errorOf(response)).toBe(
        seesFill
          ? "This planned hire has been filled. Choose the person who filled it."
          : "This planned hire can't lead a team.",
      );
    },
  );

  it.each(changingTeams.map((role) => [role]))(
    "names a removal draft to the %s only where the role sees the hiring plan",
    async (role) => {
      // Given a planned hire a waiting draft removes
      const hire = await plannedHire();
      await ok(await send(editor, "DELETE", `/api/planned-hires/${hire}`));
      const who = await test.signedIn(role);

      // When the role makes it a team's lead
      const response = await create(
        { name: `Fictional Team Removing for ${role}`, leadId: hire },
        who,
      );

      // Then only a role that sees the hiring plan's drafts is told of the removal
      const seesDrafts = seesHiringPlan({
        // The key is one of the starting roles' own.
        // eslint-disable-next-line security/detect-object-injection
        permissions: withImplied(startingRoles[role].permissions),
        dataClasses: defaultClasses,
      });
      expect(response.statusCode).toBe(400);
      expect(errorOf(response)).toBe(
        seesDrafts
          ? "This planned hire is drafted to be removed, so it can't lead a team."
          : "This planned hire can't lead a team.",
      );
    },
  );
});
