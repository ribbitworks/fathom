// SPDX-License-Identifier: Apache-2.0

// Integration tests that who joins, leaves or leads a feature team from a later day is told to roles
// that don't see people's days only once the day comes: in the change history, in clashes on
// publishing, and in refusals.

import { sessions } from "@fathom/db";
import { type ChangeHistory } from "@fathom/shared";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import { builtInChoice, errorOf, ok, unique, type User } from "./test-app.ts";
import {
  approve,
  approved,
  approver,
  change,
  changed,
  closeFeatureTeamTests,
  discard,
  drafted,
  editor,
  hireOnTeam,
  leads,
  liveTeam,
  moveTeamDates,
  person,
  personChanged,
  plannedHire,
  planner,
  proposer,
  reject,
  send,
  startFeatureTeamTests,
  teamSeen,
  test,
  today,
} from "./test-feature-teams.ts";

// Edits teams, removals included, without seeing people's days.
let editorWithoutDays: User;

beforeAll(async () => {
  await startFeatureTeamTests();
  editorWithoutDays = await test.signedIn([
    "people:view",
    "feature-teams:view",
    "feature-teams:edit",
  ]);
});

afterAll(closeFeatureTeamTests);

const later = "2099-02-01";

const named = async () => {
  const preferredName = unique("Fictional Person");
  return { preferredName, id: await person({ preferredName }) };
};

// What a reader is told of a team's members and lead, across its whole history.
const historyOf = async (team: string, who: User) =>
  (await ok<ChangeHistory>(await send(who, "GET", "/api/changes"))).entries
    .flatMap(({ records }) => records)
    .filter((record) => record.kind === "feature-team" && record.name === team)
    .flatMap(({ action, fields }) => (action === "created" ? [] : fields))
    .filter(({ field }) => field === "members" || field === "leadId");

// Moves the clock past the later day, with someone new who doesn't see people's days.
const dayCome = async () => {
  const now = new Date();
  await test.connection
    .update(sessions)
    .set({ expiresAt: new Date("2100-01-01T00:00:00.000Z") });
  vi.setSystemTime(new Date("2099-02-02T12:00:00.000Z"));
  onTestFinished(() => {
    vi.setSystemTime(now);
  });
  return test.signedIn("feature-lead");
};

describe("the change history of a later change to a team", () => {
  it.each([
    ["joins", false, (one: string) => ({ add: [one] })],
    ["leaves", true, (one: string) => ({ remove: [one] })],
    ["leads", true, (one: string) => ({ leadId: one })],
  ] as const)(
    "tells who %s only once the day comes, though approved",
    async (_, isMember, asked) => {
      const [moving, there] = [await named(), await named()];
      const name = unique("Fictional Feature Team");
      const team = await liveTeam({
        name,
        members: isMember ? [moving.id, there.id] : [there.id],
      });

      await changed(team, { ...asked(moving.id), from: later });
      const drafted = await historyOf(name, planner);
      await approved(team);

      expect(drafted).toEqual([]);
      expect(await historyOf(name, planner)).toEqual([]);
      expect(await historyOf(name, editor)).not.toEqual([]);
      expect(JSON.stringify(await historyOf(name, await dayCome()))).toContain(
        moving.preferredName,
      );
    },
  );

  it("tells who joins today, in a draft that adds another later", async () => {
    const [joining, today, there] = [
      await named(),
      await named(),
      await named(),
    ];
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name, members: [there.id] });
    await changed(team, { add: [joining.id], from: later });
    await changed(team, { add: [today.id] });

    const told = JSON.stringify(await historyOf(name, planner));

    expect(told).toContain(today.preferredName);
    expect(told).not.toContain(joining.preferredName);
  });

  it("tells a Feature Lead of their own change over a later one, alone", async () => {
    const [joining, mine, there] = [
      await named(),
      await named(),
      await named(),
    ];
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name, members: [there.id] });
    await changed(team, { add: [joining.id], from: later });
    await changed(team, { add: [mine.id] }, proposer);

    const told = JSON.stringify(await historyOf(name, proposer));

    expect(told).toContain(mine.preferredName);
    expect(told).not.toContain(joining.preferredName);
  });

  it("tells of a lead chosen today in place of a later one, from the lead until then", async () => {
    const [leads, leading, mine] = [
      await named(),
      await named(),
      await named(),
    ];
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({
      name,
      members: [leads.id, leading.id, mine.id],
      leadId: leads.id,
    });
    await changed(team, { leadId: leading.id, from: later });
    await changed(team, { leadId: mine.id }, proposer);

    expect(await historyOf(name, proposer)).toMatchObject([
      { oldValue: leads.preferredName, newValue: mine.preferredName },
    ]);
  });

  it("follows where people's days are kept now, whenever they changed", async () => {
    const joining = await named();
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name, members: [await person()] });
    await moveTeamDates("general");
    try {
      await changed(team, { add: [joining.id], from: later });
      expect(await historyOf(name, planner)).not.toEqual([]);
    } finally {
      await moveTeamDates("personal");
    }

    expect(await historyOf(name, planner)).toEqual([]);
  });

  it("tells who fills a planned hire on a team from today", async () => {
    const filler = await named();
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name });
    const hire = await plannedHire({
      stateId: await builtInChoice(test.connection, "hiring-states", "open"),
    });
    await hireOnTeam(team, hire, { fromDate: "2026-04-01" });
    await ok(
      await send(editor, "POST", `/api/planned-hires/${hire}/fill`, {
        by: "existing person",
        personId: filler.id,
      }),
    );

    await ok(
      await send(approver, "POST", "/api/drafts/approval", {
        plannedHires: [hire],
      }),
    );

    expect(JSON.stringify(await historyOf(name, planner))).toContain(
      filler.preferredName,
    );
  });
});

describe("a Feature Lead publishing over a later change", () => {
  it("adds their own and keeps those joining later, told of nobody else", async () => {
    const [joining, mine] = [await named(), await named()];
    const team = await liveTeam({ members: [await person()] });
    await ok(
      await change(team, { add: [mine.id] }, proposer, { publish: false }),
    );
    await changed(team, { add: [joining.id], from: later });

    const published = await send(proposer, "POST", "/api/unpublished/publish");

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect(await teamSeen(team)).toMatchObject({
      members: expect.arrayContaining([mine.id, joining.id]) as string[],
      draft: { days: { [joining.id]: later } },
    });
  });

  it.each([
    ["later", later],
    ["from an earlier day", "2026-01-05"],
  ])(
    "adds someone from today whom a draft adds %s, and another",
    async (_, from) => {
      const [both, mine] = [await named(), await named()];
      const team = await liveTeam({ members: [await person()] });
      await ok(
        await change(team, { add: [both.id, mine.id] }, proposer, {
          publish: false,
        }),
      );
      await changed(team, { add: [both.id], from });

      const published = await send(
        proposer,
        "POST",
        "/api/unpublished/publish",
      );
      await approved(team);

      expect(published.json()).toEqual({ total: 1, left: 0 });
      expect((await teamSeen(team))?.members).toEqual(
        expect.arrayContaining([both.id, mine.id]),
      );
    },
  );

  it("keeps someone who leaves later as the lead they chose", async () => {
    const [leading, mine] = [await named(), await named()];
    const team = await liveTeam({ members: [leading.id] });
    await ok(
      await change(team, { add: [mine.id], leadId: leading.id }, proposer, {
        publish: false,
      }),
    );
    await changed(team, { remove: [leading.id], from: later });

    const published = await send(proposer, "POST", "/api/unpublished/publish");

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect(await teamSeen(team)).toMatchObject({ leadId: leading.id });
  });

  it("keeps someone approved to join on a day that came while it waited", async () => {
    const [joined, joining, mine] = [
      await person(),
      await person(),
      await person(),
    ];
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [joined], from: later });
    await approved(team);
    await ok(await change(team, { add: [mine] }, proposer, { publish: false }));
    await changed(team, { add: [joining], from: "2099-06-01" });
    await dayCome();

    const published = await send(proposer, "POST", "/api/unpublished/publish");

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect((await teamSeen(team))?.members).toEqual(
      expect.arrayContaining([joined, joining, mine]),
    );
  });

  it("takes out someone a draft adds today, though it since adds another later", async () => {
    const [dan, joining] = [await named(), await named()];
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [dan.id] });
    await ok(
      await change(team, { remove: [dan.id] }, proposer, { publish: false }),
    );
    await changed(team, { add: [joining.id], from: later });

    const published = await send(proposer, "POST", "/api/unpublished/publish");

    expect(published.json()).toEqual({ total: 1, left: 0 });
    const members = (await teamSeen(team))?.members;
    expect(members).toContain(joining.id);
    expect(members).not.toContain(dan.id);
  });

  it("may take out someone a draft makes the lead later", async () => {
    const [leads, leading] = [await named(), await named()];
    const team = await liveTeam({
      members: [leads.id, leading.id],
      leadId: leads.id,
    });
    await ok(
      await change(team, { remove: [leading.id] }, proposer, {
        publish: false,
      }),
    );
    await changed(team, { leadId: leading.id, from: later });

    const published = await send(proposer, "POST", "/api/unpublished/publish");

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect(await teamSeen(team)).toMatchObject({ leadId: leads.id });
  });

  it("may choose only a lead, whom a draft takes out later", async () => {
    const leading = await person();
    const team = await liveTeam({ members: [leading, await person()] });
    await ok(
      await change(team, { leadId: leading }, proposer, { publish: false }),
    );
    await changed(team, { remove: [leading], from: later });

    const published = await send(proposer, "POST", "/api/unpublished/publish");

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect(await teamSeen(team)).toMatchObject({ leadId: leading });
  });

  it("keeps their own in a team left unpublished while a later draft is approved", async () => {
    const [both, mine] = [await person(), await person()];
    const [first, team] = [
      await liveTeam({ members: [await person()] }),
      await liveTeam({ members: [await person()] }),
    ];
    await ok(
      await change(team, { add: [both, mine] }, proposer, { publish: false }),
    );
    await ok(
      await change(first, { add: [mine] }, proposer, { publish: false }),
    );
    await changed(team, { add: [both], from: later });
    await ok(
      await send(proposer, "POST", "/api/unpublished/publish", {
        drafts: { featureTeams: [first] },
      }),
    );
    await approved(team);

    await ok(await send(proposer, "POST", "/api/unpublished/publish"));

    expect((await teamSeen(team))?.members).toEqual(
      expect.arrayContaining([both, mine]),
    );
  });

  it("has the lead they chose from today, though a later lead's day moves", async () => {
    const [leading, mine] = [await person(), await person()];
    const team = await liveTeam({ members: [leading, mine] });
    await changed(team, { leadId: leading, from: later });
    await ok(
      await change(team, { leadId: mine }, proposer, { publish: false }),
    );
    await changed(team, { leadId: leading, from: "2099-06-01" });

    const published = await send(proposer, "POST", "/api/unpublished/publish");
    await approved(team);

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect(await leads(team)).toEqual([
      expect.objectContaining({ leadId: mine, fromDate: today }),
    ]);
  });

  it("has someone lead from today whom a draft has leading later, though the day moves", async () => {
    const leading = await person();
    const team = await liveTeam({ members: [leading] });
    await changed(team, { leadId: leading, from: later });
    await ok(
      await change(team, { leadId: leading }, proposer, { publish: false }),
    );
    await changed(team, { leadId: leading, from: "2099-06-01" });

    const published = await send(proposer, "POST", "/api/unpublished/publish");
    await approved(team);

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect(await leads(team)).toEqual([
      expect.objectContaining({ leadId: leading, fromDate: today }),
    ]);
  });

  it("takes a lead away from today whom a draft takes away later, though the day moves", async () => {
    const leading = await person();
    const team = await liveTeam({ members: [leading], leadId: leading });
    await changed(team, { leadId: null, from: later });
    await ok(
      await change(team, { leadId: null }, proposer, { publish: false }),
    );
    await changed(team, { leadId: null, from: "2099-06-01" });

    const published = await send(proposer, "POST", "/api/unpublished/publish");
    await approved(team);

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect(await teamSeen(team)).toMatchObject({ leadId: null });
  });

  it("gives up a lead from today where a draft since has another leading later", async () => {
    const [leading, other] = [await person(), await person()];
    const team = await liveTeam({ members: [leading, other] });
    await changed(team, { leadId: leading, from: later });
    await ok(
      await change(team, { leadId: leading }, proposer, { publish: false }),
    );
    await changed(team, { leadId: other, from: later });

    const published = await send(proposer, "POST", "/api/unpublished/publish");

    expect(published.json()).toHaveProperty("givenUp");
    expect(await teamSeen(team)).toMatchObject({ leadId: other });
  });

  it("is asked only about who joins today", async () => {
    const [joining, today, mine] = [
      await named(),
      await named(),
      await named(),
    ];
    const team = await liveTeam({ members: [await person()] });
    await ok(
      await change(team, { add: [mine.id] }, proposer, { publish: false }),
    );
    await changed(team, { add: [joining.id], from: later });
    await changed(team, { add: [today.id] });

    const asked = await send(proposer, "POST", "/api/unpublished/publish");

    expect(asked.statusCode).toBe(409);
    expect(asked.body).toContain(today.preferredName);
    expect(asked.body).not.toContain(joining.preferredName);
    await send(proposer, "POST", "/api/unpublished/discard");
  });

  it("gives up their lead for one who leads later, naming nobody", async () => {
    const [leading, mine] = [await named(), await named()];
    const team = await liveTeam({ members: [leading.id, mine.id] });
    await ok(
      await change(team, { leadId: mine.id }, proposer, { publish: false }),
    );
    await changed(team, { leadId: leading.id, from: later });

    const published = await send(proposer, "POST", "/api/unpublished/publish");

    expect(published.json()).toMatchObject({ givenUp: [{ field: "leadId" }] });
    expect(published.body).not.toContain(leading.preferredName);
  });
});

describe("a Feature Lead discarding a team's draft", () => {
  // What someone who sees people's days is shown of a team and its draft.
  const shown = async (team: string) => {
    const seen = await teamSeen(team);
    const { changed: fields, days, leadDay } = seen?.draft ?? {};
    return {
      name: seen?.name,
      leadId: seen?.leadId,
      members: seen?.members,
      fields,
      days,
      leadDay,
    };
  };

  it.each([
    ["joins", false, (one: string) => ({ add: [one] })],
    ["leaves", true, (one: string) => ({ remove: [one] })],
    ["leads", true, (one: string) => ({ leadId: one })],
  ] as const)(
    "keeps who %s later, and discards the rest",
    async (_, isMember, asked) => {
      const [moving, mine, there] = [
        await person(),
        await person(),
        await person(),
      ];
      const team = await liveTeam({
        members: isMember ? [moving, there] : [there],
      });
      await changed(team, { ...asked(moving), from: later });
      const before = await shown(team);
      await changed(
        team,
        { add: [mine], name: unique("Fictional Renamed") },
        proposer,
      );

      await ok(await discard(team, proposer));

      expect(await shown(team)).toEqual(before);
    },
  );

  it("keeps a lead who leaves later, though they chose another", async () => {
    const [leading, mine] = [await person(), await person()];
    const team = await liveTeam({ members: [leading, mine], leadId: leading });
    await changed(team, { remove: [leading], from: later });
    const before = await shown(team);
    await changed(team, { leadId: mine }, proposer);

    await ok(await discard(team, proposer));

    expect(await shown(team)).toEqual(before);
  });

  it.each([
    ["an unpublished change to the same person", { add: "joining" }],
    ["an unpublished removal of the team", undefined],
  ] as const)("keeps who joins later under %s", async (_, asked) => {
    const joining = await person();
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [joining], from: later });
    const before = await shown(team);
    const url = `/api/feature-teams/${team}`;
    await ok(
      asked === undefined
        ? await send(editorWithoutDays, "DELETE", url, undefined, {
            publish: false,
          })
        : await change(team, { add: [joining] }, proposer, { publish: false }),
    );

    const who = asked === undefined ? editorWithoutDays : proposer;
    await ok(await send(who, "DELETE", `${url}/draft`));

    expect(await shown(team)).toEqual(before);
  });

  it("discards all of it where nothing in it is from later", async () => {
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { name: unique("Fictional Renamed") });
    await changed(team, { add: [await person()] }, proposer);

    await ok(await discard(team, proposer));

    expect((await teamSeen(team))?.draft).toBeUndefined();
  });

  it("leaves the later part with its maker once it's rejected, so the Feature Lead discards only their own", async () => {
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [await person()], from: later });
    await changed(team, { add: [await person()] }, proposer);
    await ok(await reject(team));

    await ok(
      await send(proposer, "POST", "/api/unpublished/discard", {
        drafts: { featureTeams: [team] },
      }),
    );

    expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
    expect((await teamSeen(team))?.draft).toMatchObject({
      state: "rejected",
    });
    await ok(
      await send(editor, "POST", "/api/unpublished/discard", {
        drafts: { featureTeams: [team] },
      }),
    );
  });
});

describe("a Feature Lead changing a team a later change waits on", () => {
  const undo = (changeSetId: string | null) =>
    send(proposer, "POST", `/api/undo/${String(changeSetId)}`);

  it("changes nothing by asking for the team as it is today", async () => {
    const [joining, leaving] = [await person(), await person()];
    const team = await liveTeam({ members: [leaving, await person()] });
    await changed(team, { add: [joining], from: later });
    await changed(team, { remove: [leaving], from: later });

    expect(
      await changed(team, { remove: [joining], add: [leaving] }, proposer),
    ).toBeNull();
    expect((await teamSeen(team))?.draft?.days).toEqual({
      [joining]: later,
      [leaving]: later,
    });
  });

  it("undoes their own change of lead, putting back the later one", async () => {
    const [leading, mine] = [await person(), await person()];
    const team = await liveTeam({ members: [leading, mine] });
    await changed(team, { leadId: leading, from: later });
    const made = await changed(team, { leadId: mine }, proposer);

    await ok(await undo(made));

    expect((await teamSeen(team))?.draft).toMatchObject({ leadDay: later });
  });
});

describe("who changed a team's draft", () => {
  it("counts its maker, though whom they added has yet to start since", async () => {
    const joining = await person();
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [joining] }, proposer);
    await personChanged(joining, { startDate: "2099-01-01" });

    await ok(await discard(team, proposer));

    expect((await teamSeen(team))?.draft).toBeUndefined();
  });

  it("is told without whoever only dated someone later", async () => {
    const joining = await person();
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [joining], from: later }, approver);
    await changed(team, { add: [joining] }, proposer);
    const own = await drafted({}, proposer);
    const editorsTold = async (id: string, who: User) =>
      (await teamSeen(id, who))?.draft?.editors;

    expect(await editorsTold(team, editor)).toHaveLength(2);
    expect(await editorsTold(team, planner)).toEqual(
      await editorsTold(own.id, planner),
    );
  });
});

describe("a Feature Lead choosing a lead", () => {
  it("may choose someone a later draft adds, who joins today", async () => {
    const joining = await person();
    const team = await liveTeam({ members: [await person()] });
    await changed(team, { add: [joining], from: later });

    const response = await change(team, { leadId: joining }, proposer);

    expect(response.statusCode, response.body).toBe(200);
    expect(await teamSeen(team, proposer)).toMatchObject({ leadId: joining });
  });

  it("may have a planned hire lead before a later change of lead, told nothing of it", async () => {
    const leading = await person();
    const team = await liveTeam({ members: [leading, await person()] });
    await changed(team, { leadId: leading, from: later });
    await approved(team);

    const response = await change(
      team,
      { leadId: await plannedHire(), from: "2026-12-01" },
      proposer,
    );

    expect(response.statusCode, response.body).toBe(200);
  });

  it("can't replace someone approved to lead from the same later day", async () => {
    const leading = await person();
    const team = await liveTeam({ members: [leading, await person()] });
    await changed(team, { leadId: leading, from: later });
    await approved(team);
    const hire = await plannedHire();
    await ok(await change(team, { leadId: hire, from: later }, proposer));

    const response = await approve(team);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toContain("no longer fits");
  });
});
