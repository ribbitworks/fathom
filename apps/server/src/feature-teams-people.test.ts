// SPDX-License-Identifier: Apache-2.0

// Integration tests for the feature teams each person and planned hire is on, as People names them,
// with the drafts renaming them.

import { type Person } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ok, testPosition, unique, type User } from "./test-app.ts";
import {
  test,
  editor,
  approver,
  planner,
  startFeatureTeamTests,
  closeFeatureTeamTests,
  send,
  person,
  liveTeam,
  change,
  changed,
  discard,
  onTeamFrom,
  proposer,
  reject,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

describe("each person's feature teams on People", () => {
  const peopleSeen = async (who: User, on?: string) =>
    (
      await ok<{ people: Person[] }>(
        await send(
          who,
          "GET",
          on === undefined ? "/api/people" : `/api/people?on=${on}`,
        ),
      )
    ).people;

  const teamsOf = async (personId: string, who = editor, on?: string) =>
    (await peopleSeen(who, on)).find(({ id }) => id === personId)?.featureTeams;

  it("names each live team someone is on, by name, to readers who see feature teams", async () => {
    // Given someone on two teams, named so the second comes first
    const member = await person();
    const later = await liveTeam({ name: unique("Fictional Zeta Team") });
    const earlier = await liveTeam({ name: unique("Fictional Alpha Team") });
    await onTeamFrom(later, [member]);
    await onTeamFrom(earlier, [member]);

    // When People is read by a reader without Personal details
    const teams = await teamsOf(member, planner);

    // Then both teams are named, in order of name
    expect(teams?.map(({ id }) => id)).toEqual([earlier, later]);
    expect(teams?.[0]?.name).toMatch(/^Fictional Alpha Team/);
  });

  it("names no team for someone on none", async () => {
    const loner = await person();

    expect(await teamsOf(loner, planner)).toEqual([]);
  });

  it("gives each team its colour, for its square", async () => {
    const member = await person();
    const name = unique("Fictional Coloured Team");
    const id = await liveTeam({ name });
    await onTeamFrom(id, [member]);
    const coloured = await send(
      editor,
      "PUT",
      `/api/feature-teams/${id}/colour`,
      { colour: "teal" },
    );
    expect(coloured.statusCode).toBe(204);
    const everyone = await peopleSeen(editor);
    expect(everyone.find((one) => one.id === member)?.featureTeams).toEqual([
      { id, name, colour: "teal" },
    ]);
  });

  it("names a team as its waiting draft renames it, with the rename beside", async () => {
    // Given someone on a live team, with a submitted draft renaming it
    const member = await person();
    const name = unique("Fictional Live Team");
    const renamed = unique("Fictional Renamed");
    const id = await liveTeam({ name });
    await onTeamFrom(id, [member]);
    await changed(id, { name: renamed });

    // When its maker and another reader read People
    for (const who of [editor, planner]) {
      // Then the team is named as renamed, with the rename and the live name beside
      const teams = await teamsOf(member, who);
      expect(teams).toHaveLength(1);
      expect(teams?.[0]).toMatchObject({
        id,
        name: renamed,
        colour: null,
        draft: {
          action: "changed",
          changed: ["name"],
          live: { name },
          state: "waiting",
        },
      });
    }
    await ok(await discard(id));
  });

  it("tells only the rename of a draft that changes the lead too", async () => {
    // Given a team renamed and given a new lead in one draft
    const member = await person();
    const newLead = await person();
    const name = unique("Fictional Led Team");
    const id = await liveTeam({ name });
    await onTeamFrom(id, [member]);
    await changed(id, {
      name: unique("Fictional Relabelled"),
      leadId: newLead,
    });

    // When People is read
    const [team] = (await teamsOf(member)) ?? [];

    // Then its draft names the rename alone, and nothing of the lead
    expect(team?.draft?.changed).toEqual(["name"]);
    expect(team?.draft?.live).toEqual({ name });
    expect(JSON.stringify(team)).not.toContain(newLead);
    await ok(await discard(id));
  });

  it("tells nothing of a draft that changes only the lead", async () => {
    const member = await person();
    const name = unique("Fictional Steady Team");
    const id = await liveTeam({ name });
    await onTeamFrom(id, [member]);
    await changed(id, { leadId: await person() });

    expect(await teamsOf(member)).toEqual([{ id, name, colour: null }]);
    await ok(await discard(id));
  });

  it("names only who renamed a team, not who changed its lead, to another reader", async () => {
    // Given a team one maker renames and another gives a new lead, in one draft
    const member = await person();
    const name = unique("Fictional Shared Team");
    const id = await liveTeam({ name });
    await onTeamFrom(id, [member]);
    await changed(id, { name: unique("Fictional Joint Name") });
    await changed(id, { leadId: await person() }, proposer);

    // When a reader who made neither change reads People
    const [team] = (await teamsOf(member, planner)) ?? [];

    // Then the draft names its renamer alone
    expect(team?.draft?.changed).toEqual(["name"]);
    expect(team?.draft?.editors).toHaveLength(1);
    expect(Object.keys(team?.draft?.changedBy ?? {})).toEqual(["name"]);
    expect(team?.draft?.shared).toBeUndefined();
    await ok(await discard(id));
  });

  it("gives its maker no reason for a rejected draft that changed the lead as well as the name", async () => {
    const member = await person();
    const name = unique("Fictional Turned Down");
    const id = await liveTeam({ name });
    await onTeamFrom(id, [member]);
    await changed(id, {
      name: unique("Fictional Refused"),
      leadId: await person(),
    });
    await ok(await reject(id));

    const [team] = (await teamsOf(member, editor)) ?? [];

    expect(team?.draft?.state).toBe("rejected");
    expect(team?.draft).not.toHaveProperty("reason");
  });

  it("gives its maker the reason for a rejected rename alone", async () => {
    const member = await person();
    const id = await liveTeam({ name: unique("Fictional Named Again") });
    await onTeamFrom(id, [member]);
    await changed(id, { name: unique("Fictional Not This") });
    await ok(await reject(id));

    const [team] = (await teamsOf(member, editor)) ?? [];

    expect(team?.draft).toMatchObject({
      state: "rejected",
      reason: "Fictional reason",
    });
  });

  it("keeps a rename not yet submitted from everyone but its maker", async () => {
    // Given a rename its maker hasn't submitted
    const member = await person();
    const name = unique("Fictional Quiet Team");
    const renamed = unique("Fictional Private Name");
    const id = await liveTeam({ name });
    await onTeamFrom(id, [member]);
    expect(
      (await change(id, { name: renamed }, editor, { publish: false }))
        .statusCode,
    ).toBe(200);

    // When its maker and another reader read People
    const mine = await teamsOf(member, editor);
    const theirs = await teamsOf(member, planner);

    // Then only its maker sees it
    expect(mine?.[0]?.name).toBe(renamed);
    expect(theirs).toEqual([{ id, name, colour: null }]);
    await ok(await discard(id));
  });

  it("names no team for a planned hire", async () => {
    // Given a planned hire, drafted and approved, so it is live
    const { ids } = await ok<{ ids: string[] }>(
      await send(editor, "POST", "/api/planned-hires", {
        hires: [{ positionId: testPosition, targetDate: "2027-03-15" }],
      }),
      201,
    );
    const hire = String(ids[0]);
    await ok(
      await send(approver, "POST", "/api/drafts/approval", {
        plannedHires: [hire],
      }),
    );

    // When People is read, its planned hires among its rows
    const row = (await peopleSeen(editor)).find(({ id }) => id === hire);

    // Then the hire is on no team
    expect(row?.kind).toBe("planned-hire");
    expect(row?.featureTeams).toEqual([]);
  });

  it("names the teams of the day People shows", async () => {
    // Given someone allocated to a team's work from a later month
    const joinsLater = await person();
    const id = await liveTeam({ from: "2025-01-15" });
    await onTeamFrom(id, [joinsLater], "2099-02-01");

    // When People is read on the day before and the day itself
    const before = await teamsOf(joinsLater, editor, "2099-01-31");
    const after = await teamsOf(joinsLater, editor, "2099-02-01");

    // Then they are on it only from that day
    expect(before).toEqual([]);
    expect(after?.map((team) => team.id)).toEqual([id]);
  });

  it("is sent to no reader who doesn't see feature teams", async () => {
    // Given someone on a team, and a reader who sees people but not feature teams
    const lead = await person();
    await liveTeam({ leadId: lead });
    const peopleOnly = await test.signedIn(["people:view"]);

    // When that reader reads People
    const read = await ok<{ people: Person[]; order: string[] }>(
      await send(peopleOnly, "GET", "/api/people"),
    );

    // Then no one's feature teams are sent, nor the column in the order
    expect(read.people.some(({ id }) => id === lead)).toBe(true);
    expect(read.people.every((one) => !("featureTeams" in one))).toBe(true);
    expect(read.order).not.toContain("featureTeams");
    expect(
      (await ok<{ order: string[] }>(await send(planner, "GET", "/api/people")))
        .order,
    ).toContain("featureTeams");
  });
});
