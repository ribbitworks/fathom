// SPDX-License-Identifier: Apache-2.0

// Integration tests for private changes to feature teams, and their drafts, as the data under them
// changes: each is checked on publishing by the rules a fresh change goes through, refused with the
// reason a fresh change gets, naming the team, and keeps to whom its makers added or removed.

import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { sessions } from "@fathom/db";
import { permissionSchema } from "@fathom/shared";
import { errorOf, ok, unique } from "./test-app.ts";
import { readToday } from "./data/settings.ts";
import {
  approved,
  change,
  changed,
  closeFeatureTeamTests,
  discard,
  editor,
  leads,
  liveTeam,
  memberships,
  person,
  proposer,
  send,
  sorted,
  startFeatureTeamTests,
  teamSeen,
  test,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

describe("publishing a private change to a feature team", () => {
  it("is refused for a name another team has taken since", async () => {
    // Given the editor's private rename of one team, and another editor's rename of another team
    // to the same name, published since
    const name = unique("Fictional Taken");
    const [mine, theirs] = [await liveTeam(), await liveTeam()];
    const renamed = await change(mine, { name }, editor, { publish: false });
    expect(renamed.statusCode, renamed.body).toBe(200);
    const other = await test.signedIn("workforce-administrator");
    await changed(theirs, { name }, other);

    const response = await send(editor, "POST", "/api/unpublished/publish");

    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toBe(
      `The feature team ${name}: Another feature team has that name`,
    );
    await send(editor, "POST", "/api/unpublished/discard");
  });

  it.each([
    ["today", undefined],
    ["from a later day", "2099-03-01"],
  ])("%s keeps the day someone approved since joins", async (_, from) => {
    // Given a published draft adding someone from a later day, and another editor's private change
    // adding someone else
    const [joining, mine] = [await person(), await person()];
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [joining], from: "2099-02-01" });
    const other = await test.signedIn("workforce-administrator");
    await ok(
      await change(team, { add: [mine], from }, other, { publish: false }),
    );

    // When the draft is approved, then the private change is published and approved
    await approved(team);
    await ok(await send(other, "POST", "/api/unpublished/publish"));
    await approved(team);

    // Then each joins on their own day
    const joined = await memberships(team);
    expect(joined).toContainEqual({
      personId: joining,
      member: true,
      fromDate: "2099-02-01",
    });
    expect(joined).toContainEqual({
      personId: mine,
      member: true,
      fromDate: from ?? (await readToday(test.connection)),
    });
    expect(joined).toHaveLength(3);
  });
});

describe("a private change made over a draft its maker can't see", () => {
  // A team with a published draft adding someone from a later day, which a Feature Lead can't see.
  const overHidden = async (changing: (mine: string) => object) => {
    const [joining, mine, there] = [
      await person(),
      await person(),
      await person(),
    ];
    const team = await liveTeam({ members: [there] });
    await changed(team, { add: [joining], from: "2099-02-01" });
    expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
    await ok(await change(team, changing(mine), proposer, { publish: false }));
    return { team, joining, mine, there };
  };

  it.each([
    ["discarded", async (team: string) => ok(await discard(team))],
    [
      "changed to leave them out",
      (team: string, joining: string) => changed(team, { remove: [joining] }),
    ],
  ])(
    "adds only whom its maker added, once the draft is %s",
    async (_, decide) => {
      const { team, joining, mine, there } = await overHidden((one) => ({
        add: [one],
      }));

      // When the draft is decided
      await decide(team, joining);

      // Then the Feature Lead is told of nobody joining later
      const seen = await teamSeen(team, proposer);
      expect(seen?.members).toEqual(sorted(mine, there));

      // And publishing and approving their change adds only the one they added, from today
      await ok(await send(proposer, "POST", "/api/unpublished/publish"));
      await approved(team);
      const today = await readToday(test.connection);
      const joinedToday = (await memberships(team)).filter(
        ({ personId, fromDate }) => fromDate === today && personId !== there,
      );
      expect(joinedToday.map(({ personId }) => personId)).toEqual([mine]);
    },
  );
});

describe("a team's changes waiting while a later day comes", () => {
  // A team with someone approved to join it, or leave it, later.
  const teamWithMove = async (joins: boolean) => {
    const moving = await person();
    const team = await liveTeam({
      members: [await person(), ...(joins ? [] : [moving])],
    });
    await changed(team, {
      [joins ? "add" : "remove"]: [moving],
      from: "2099-02-01",
    });
    await approved(team);
    return { team, moving };
  };

  // Moves the clock past that day, keeping everyone signed in, with someone to edit and approve.
  const dayCome = async () => {
    await test.connection
      .update(sessions)
      .set({ expiresAt: new Date("2100-01-01T00:00:00.000Z") });
    const now = new Date();
    vi.setSystemTime(new Date("2099-02-02T12:00:00.000Z"));
    onTestFinished(() => {
      vi.setSystemTime(now);
    });
    return test.signedIn([...permissionSchema.options]);
  };

  it.each([
    ["joins", true],
    ["leaves", false],
  ])(
    "leave alone someone who %s the team then, once approved",
    async (_, joins) => {
      const { team, moving } = await teamWithMove(joins);
      const added = await person();
      await changed(team, { add: [added] });

      const later = await dayCome();
      const waiting = (await teamSeen(team, later))?.members;
      await approved(team, later);

      expect(waiting).toContain(added);
      expect(waiting?.includes(moving)).toBe(joins);
      expect((await teamSeen(team, later))?.members).toEqual(waiting);
    },
  );

  it("leave alone someone who joins then, though edited and put back since", async () => {
    const { team, moving } = await teamWithMove(true);
    const [added, tried] = [await person(), await person()];
    await changed(team, { add: [added] });

    const later = await dayCome();
    const privately = { publish: false };
    await ok(await change(team, { add: [tried] }, later, privately));
    await ok(await change(team, { remove: [tried] }, later, privately));
    await changed(await liveTeam(), { name: unique("Fictional Other") }, later);
    await approved(team, later);

    const members = (await teamSeen(team, later))?.members;
    expect(members).toEqual(expect.arrayContaining([added, moving]));
  });

  it("ask nothing about someone who joins then, on publishing", async () => {
    const { team, moving } = await teamWithMove(true);
    const added = await person();
    const who = await test.signedIn([...permissionSchema.options]);
    await ok(await change(team, { add: [added] }, who, { publish: false }));

    await dayCome();
    await ok(await send(who, "POST", "/api/unpublished/publish"));

    expect((await teamSeen(team, who))?.members).toEqual(
      expect.arrayContaining([added, moving]),
    );
  });

  it("leave alone someone who joins then, when undone", async () => {
    const { team, moving } = await teamWithMove(true);
    const added = await person();
    const who = await test.signedIn([...permissionSchema.options]);
    const changeSetId = await changed(team, { add: [added] }, who);

    await dayCome();
    await ok(await send(who, "POST", `/api/undo/${String(changeSetId)}`));

    const members = (await teamSeen(team, who))?.members;
    expect(members).toContain(moving);
    expect(members).not.toContain(added);
  });

  it("keep whom their maker took out, once the draft adding them is approved", async () => {
    // Given a draft adding someone, whom another editor privately takes out, adding someone else
    const { team, moving } = await teamWithMove(true);
    const [taken, added] = [await person(), await person()];
    await changed(team, { add: [taken] });
    const who = await test.signedIn([...permissionSchema.options]);
    const body = { add: [added], remove: [taken] };
    await ok(await change(team, body, who, { publish: false }));

    const later = await dayCome();
    await approved(team, later);

    const members = (await teamSeen(team, who))?.members;
    expect(members).toEqual(expect.arrayContaining([added, moving]));
    expect(members).not.toContain(taken);
  });

  it("keep a new lead's later day once the lead they replace leaves", async () => {
    // Given a lead approved to leave, and a private change of lead from a later day
    const [leaving, next] = [await person(), await person()];
    const team = await liveTeam({ members: [leaving, next], leadId: leaving });
    await changed(team, { remove: [leaving], from: "2099-02-01" });
    await approved(team);
    const who = await test.signedIn([...permissionSchema.options]);
    const body = { leadId: next, from: "2099-03-01" };
    await ok(await change(team, body, who, { publish: false }));

    const later = await dayCome();
    await ok(await send(who, "POST", "/api/unpublished/publish"));
    await approved(team, later);

    expect(await leads(team)).toContainEqual({
      leadId: next,
      leadPlannedHireId: null,
      fromDate: "2099-03-01",
    });
  });

  it("have no lead once the lead they choose leaves", async () => {
    const [leaving, added] = [await person(), await person()];
    const team = await liveTeam({ members: [leaving, await person()] });
    await changed(team, { remove: [leaving], from: "2099-02-01" });
    await approved(team);
    await changed(team, { leadId: leaving, from: "2099-01-15" });
    await changed(team, { add: [added] });

    const later = await dayCome();
    await approved(team, later);

    const seen = await teamSeen(team, later);
    expect(seen?.leadId).toBeNull();
    expect(seen?.members).toContain(added);
    expect(await leads(team)).toEqual([]);
  });
});
