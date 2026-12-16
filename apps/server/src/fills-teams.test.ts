// SPDX-License-Identifier: Apache-2.0

// Integration tests for filling a planned hire that leads feature teams: drafting the fill, approving
// it, which carries the hire's leads to its person, rejecting and discarding it, the change history,
// and who may draft and decide it, for every role. The hire's leads are recorded straight into their
// table, to reach each state at once.

import { people } from "@fathom/db";
import {
  type ChangeHistory,
  type Permission,
  type Person,
  startingRoles,
} from "@fathom/shared";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  builtInChoice,
  errorOf,
  generalApprover,
  ok,
  testPosition,
  unique,
  type User,
} from "./test-app.ts";
import {
  test,
  editor,
  approver,
  startFeatureTeamTests,
  closeFeatureTeamTests,
  send,
  person,
  plannedHire,
  liveTeam,
  hireLeading,
  leads,
  planner,
  changed,
  today,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

const start = "2026-09-01";

const inDraftRefusal =
  "A draft of a feature team this planned hire leads, or one making it a lead, is waiting. Approve or discard it before filling the hire.";

const endRefusal = async (id: string) => {
  const name = await nameOf(id);
  return `${name} leaves before they would lead one of the planned hire's feature teams; change the team's lead day or ${name}'s end date first`;
};

const nameOf = async (id: string) =>
  String(
    (
      await test.connection
        .select({ name: people.preferredName })
        .from(people)
        .where(eq(people.id, id))
    )[0]?.name,
  );

const openHire = async () =>
  plannedHire({
    stateId: await builtInChoice(test.connection, "hiring-states", "open"),
  });

const fill = (hire: string, body: object, who = editor) =>
  send(who, "POST", `/api/planned-hires/${hire}/fill`, body);

// Fills the hire with a new person starting on the day given, and returns how to find the person
// once approved, since a person only drafted to be added has no record yet.
async function filledByNewPerson(hire: string, startDate = start) {
  const preferredName = unique("Fictional Starter");
  await ok(
    await fill(hire, {
      by: "new person",
      preferredName,
      employeeId: unique("FS"),
      startDate,
    }),
  );
  return async () => {
    const [row] = await test.connection
      .select({ id: people.id })
      .from(people)
      .where(eq(people.preferredName, preferredName));
    return String(row?.id);
  };
}

const decide = (
  how: "approval" | "rejection",
  hire: string,
  who: User = approver,
) =>
  send(who, "POST", `/api/drafts/${how}`, {
    plannedHires: [hire],
    ...(how === "rejection" ? { reason: "Fictional reason" } : {}),
  });

// The feature team record of a change set, as a reader sees it.
async function teamRecord(changeSetId: string, who: User = approver) {
  const { entries } = await ok<ChangeHistory>(
    await send(who, "GET", "/api/changes"),
  );
  return entries
    .find((entry) => entry.id === changeSetId)
    ?.records.find((one) => one.kind === "feature-team");
}

// A team the hire leads, from April unless told otherwise.
async function ledByHire(hire: string, from = "2026-04-01") {
  const id = await liveTeam();
  await hireLeading(id, hire, from);
  return id;
}

const hireLead = (hire: string, fromDate: string) => ({
  leadId: null,
  leadPlannedHireId: hire,
  fromDate,
});

const personLead = (leadId: string, fromDate: string) => ({
  leadId,
  leadPlannedHireId: null,
  fromDate,
});

describe("filling a planned hire that leads feature teams", () => {
  it("is drafted, leaving the hire's leads as they are", async () => {
    const hire = await openHire();
    const id = await ledByHire(hire);

    await filledByNewPerson(hire);

    expect(await leads(id)).toEqual([hireLead(hire, "2026-04-01")]);
  });

  it("carries the hire's lead to its person from their start on approval", async () => {
    // Given a hire leading a team, filled by someone starting in September
    const hire = await openHire();
    const id = await ledByHire(hire);
    const filledBy = await filledByNewPerson(hire);

    // When the fill is approved
    await ok(await decide("approval", hire));

    // Then the person leads the team from their start
    expect(await leads(id)).toEqual([
      hireLead(hire, "2026-04-01"),
      personLead(await filledBy(), start),
    ]);
  });

  it("gives someone already in Fathom a team the hire leads later on the hire's own day", async () => {
    const hire = await openHire();
    const id = await ledByHire(hire, "2026-10-01");
    const filler = await person();
    await ok(await fill(hire, { by: "existing person", personId: filler }));

    await ok(await decide("approval", hire));

    expect(await leads(id)).toEqual([personLead(filler, "2026-10-01")]);
  });

  it("passes the lead to someone already in Fathom from today, leaving the hire's past days as they were", async () => {
    const hire = await openHire();
    const id = await ledByHire(hire);
    const filler = await person();
    await ok(await fill(hire, { by: "existing person", personId: filler }));

    await ok(await decide("approval", hire));

    expect(await leads(id)).toEqual([
      hireLead(hire, "2026-04-01"),
      personLead(filler, today),
    ]);
  });

  it("records the person leading as the hire stops in the change history", async () => {
    const hire = await openHire();
    await ledByHire(hire);
    await filledByNewPerson(hire);

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await decide("approval", hire),
    );

    const field = (await teamRecord(changeSetId))?.fields.find(
      (one) => one.field === "leadId",
    );
    expect(String(field?.oldValue)).toContain("Fictional Planned Hire");
    expect(String(field?.newValue)).toContain("Fictional Starter");
  });

  it("tells a reader without Personal details nothing in the history of a fill from a later day", async () => {
    const hire = await openHire();
    await ledByHire(hire);
    await filledByNewPerson(hire);

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await decide("approval", hire),
    );

    expect(await teamRecord(changeSetId)).toBeDefined();
    expect(await teamRecord(changeSetId, planner)).toBeUndefined();
  });

  it("refuses approval while a draft of a team the hire leads waits, adding no person and no records", async () => {
    // Given a fill by someone new, then a draft renaming the hire's team
    const hire = await openHire();
    const id = await ledByHire(hire);
    const filledBy = await filledByNewPerson(hire);
    await changed(id, { name: unique("Fictional Renamed Team") });

    // When the fill is approved
    const response = await decide("approval", hire);

    // Then it is refused, and nothing it would make is there
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(inDraftRefusal);
    expect(await filledBy()).toBe("undefined");
    expect(await leads(id)).toEqual([hireLead(hire, "2026-04-01")]);
  });

  it("is refused while a team's draft takes the lead from the hire", async () => {
    const hire = await openHire();
    const id = await ledByHire(hire);
    await changed(id, { leadId: null });

    const response = await fill(hire, {
      by: "existing person",
      personId: await person(),
    });

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(inDraftRefusal);
  });

  it("is refused while a team's draft makes the hire its lead", async () => {
    const hire = await openHire();
    await changed(await liveTeam(), { leadId: hire });

    const response = await fill(hire, {
      by: "existing person",
      personId: await person(),
    });

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(inDraftRefusal);
  });

  it("is refused without saying why to those who don't see the days, while the draft gives a person a later one", async () => {
    // Given a draft making someone lead a hire's team from a later day, and an editor who doesn't
    // see the days
    const hire = await openHire();
    const id = await ledByHire(hire);
    await changed(id, { leadId: await person(), from: "2099-02-01" });
    const withoutDays = await test.signedIn(
      startingRoles["workforce-administrator"].permissions.filter(
        (permission) => !permission.startsWith("personal:"),
      ),
    );

    // When that editor, and one who sees them, fill the hire
    const asked = {
      by: "existing person",
      personId: await person(),
    };
    const refusals = [];
    for (const who of [withoutDays, editor]) {
      refusals.push(errorOf(await fill(hire, asked, who)));
    }

    // Then each is refused, and only the second is told why
    expect(refusals).toEqual([
      "This planned hire can't be filled yet.",
      inDraftRefusal,
    ]);
  });

  it("is approved together with a later draft of a team the hire leads", async () => {
    // Given a fill, then a draft renaming the hire's team
    const hire = await openHire();
    const id = await ledByHire(hire);
    const filler = await person();
    await ok(await fill(hire, { by: "existing person", personId: filler }));
    await changed(id, { name: unique("Fictional Renamed Team") });

    // When both are approved at once
    const response = await send(approver, "POST", "/api/drafts/approval", {
      plannedHires: [hire],
      featureTeams: [id],
    });

    // Then the person takes the hire's place as lead of the renamed team
    expect(response.statusCode).toBe(200);
    expect((await leads(id)).at(-1)).toEqual(personLead(filler, today));
  });

  it("doesn't tell a drafter without Personal details that the person leaves before a lead day, leaving it to the Approver", async () => {
    // Given a person leaving in September and a hire leading a team from October
    const filler = await person({ endDate: "2026-09-30" });
    const hire = await openHire();
    await ledByHire(hire, "2026-10-01");
    const who = await test.signedIn(
      startingRoles["workforce-administrator"].permissions.filter(
        (permission: Permission) => !permission.startsWith("personal:"),
      ),
    );

    // When someone without Personal details drafts the fill
    const drafting = await fill(
      hire,
      { by: "existing person", personId: filler },
      who,
    );

    // Then it is drafted, and approving it is refused
    expect(drafting.statusCode).toBe(200);
    expect(errorOf(await decide("approval", hire))).toBe(
      await endRefusal(filler),
    );
  });

  it("refuses someone whose end date comes before a day the hire leads a team, when drafted and approved", async () => {
    // Given a person leaving in September and a hire leading a team from October
    const filler = await person({ endDate: "2026-09-30" });
    const hire = await openHire();
    await ledByHire(hire, "2026-10-01");
    const refusal = await endRefusal(filler);

    // Then filling with them is refused
    const drafting = await fill(hire, {
      by: "existing person",
      personId: filler,
    });
    expect(errorOf(drafting)).toBe(refusal);

    // And a fill drafted before the hire led another team is refused on approval
    const other = await openHire();
    await ok(await fill(other, { by: "existing person", personId: filler }));
    await ledByHire(other, "2026-10-01");
    const approving = await decide("approval", other);
    expect(approving.statusCode).toBe(409);
    expect(errorOf(approving)).toBe(refusal);
  });

  it("refuses approval once its person is no longer in Fathom", async () => {
    const hire = await openHire();
    await ledByHire(hire);
    const filler = await person();
    await ok(await fill(hire, { by: "existing person", personId: filler }));
    await test.connection.delete(people).where(eq(people.id, filler));

    const response = await decide("approval", hire);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe(
      "The person filling this planned hire is no longer in Fathom. Discard the fill.",
    );
  });

  it.each([["rejection"], ["discard"]] as const)(
    "leaves the hire's leads as they are on its %s",
    async (how) => {
      const hire = await openHire();
      const id = await ledByHire(hire);
      await filledByNewPerson(hire);

      await ok(
        how === "discard"
          ? await send(editor, "DELETE", `/api/planned-hires/${hire}/draft`)
          : await decide("rejection", hire),
      );

      expect(await leads(id)).toEqual([hireLead(hire, "2026-04-01")]);
    },
  );
});

describe("who may decide a fill carrying feature teams", () => {
  // A fill by someone already in Fathom in the hire's position, whose own draft holds nothing, so
  // only the carried teams need sight of Personal details.
  async function fillOnTeam(leading = true) {
    const hire = await openHire();
    if (leading) await ledByHire(hire);
    const filler = await person({ positionId: testPosition });
    await ok(await fill(hire, { by: "existing person", personId: filler }));
    return hire;
  }

  it("refuses an Approver who doesn't see Personal details", async () => {
    const who = await test.signedIn(generalApprover);

    const response = await decide("approval", await fillOnTeam(), who);

    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(
      "Filling this planned hire moves its feature teams too, so an Approver who sees feature teams and Personal details must decide this draft.",
    );
  });

  it("lets that Approver decide a fill carrying no team", async () => {
    const who = await test.signedIn(generalApprover);

    expect(
      (await decide("approval", await fillOnTeam(false), who)).statusCode,
    ).toBe(200);
  });

  const withoutTeams = startingRoles["project-manager"].permissions.filter(
    (permission: Permission) => permission !== "feature-teams:view",
  );

  it("refuses an Approver who doesn't see feature teams", async () => {
    const who = await test.signedIn(withoutTeams);

    expect(
      (await decide("rejection", await fillOnTeam(), who)).statusCode,
    ).toBe(403);
  });

  it("is marked as needing another approver only for an Approver who doesn't see feature teams", async () => {
    const hire = await fillOnTeam();
    const marked = async (who: User) => {
      const draft = (
        await ok<{ people: Person[] }>(await send(who, "GET", "/api/people"))
      ).people.find(({ id }) => id === hire)?.draft;
      return [draft?.needsOtherApprover, draft?.holdsUnseen];
    };

    expect(await marked(await test.signedIn(withoutTeams))).toEqual([
      true,
      true,
    ]);
    expect(await marked(approver)).toEqual([undefined, undefined]);
  });

  const deciders = new Set(["project-manager", "engineering-director"]);

  it.each(Object.keys(startingRoles).map((role) => [role]))(
    "allows or refuses the %s to approve one",
    async (role) => {
      const hire = await fillOnTeam();
      const who = await test.signedIn(role as keyof typeof startingRoles);

      const response = await decide("approval", hire, who);

      expect(response.statusCode).toBe(deciders.has(role) ? 200 : 403);
    },
  );
});

describe("who may draft a fill of a hire leading a team", () => {
  const fillers = new Set(["engineering-director", "workforce-administrator"]);

  it.each(Object.keys(startingRoles).map((role) => [role]))(
    "allows or refuses the %s",
    async (role) => {
      const hire = await openHire();
      await ledByHire(hire);
      const who = await test.signedIn(role as keyof typeof startingRoles);

      const response = await fill(
        hire,
        { by: "existing person", personId: await person() },
        who,
      );

      expect(response.statusCode).toBe(fillers.has(role) ? 200 : 403);
    },
  );
});
