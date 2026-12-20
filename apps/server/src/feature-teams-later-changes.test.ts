// SPDX-License-Identifier: Apache-2.0

// Integration tests that who leads a feature team from a later day is told to roles that don't see
// people's days only once the day comes: in the change history, on publishing, and in refusals.

import { sessions, userRoles } from "@fathom/db";
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from "vitest";
import type { ChangeHistory } from "@fathom/shared";
import { findStartingRole } from "./data/roles.ts";
import { builtInChoice, errorOf, ok, unique } from "./test-app.ts";
import {
  approve,
  approved,
  approver,
  change,
  changed,
  closeFeatureTeamTests,
  discard,
  editor,
  endDated,
  historyOf,
  later,
  liveTeam,
  moveTeamDates,
  named,
  person,
  personChanged,
  plannedHire,
  planner,
  proposer,
  send,
  startFeatureTeamTests,
  teamSeen,
  test,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

// A change another's waiting draft holds stays private, so none is left for the next test to submit.
afterEach(async () => {
  await ok(await send(proposer, "POST", "/api/unpublished/discard"));
});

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
    ["starts leading", false, (one: string) => ({ leadId: one })],
    ["stops leading", true, () => ({ leadId: null })],
  ] as const)(
    "tells who %s only once the day comes, though approved",
    async (_, leadsNow, asked) => {
      const moving = await named();
      const name = unique("Fictional Feature Team");
      const team = await liveTeam({
        name,
        leadId: leadsNow ? moving.id : null,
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

  it("tells of a lead chosen today in place of a later one, from the lead until then", async () => {
    const [leads, leading, mine] = [
      await named(),
      await named(),
      await named(),
    ];
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name, leadId: leads.id });
    await changed(team, { leadId: leading.id, from: later });
    await changed(team, { leadId: mine.id }, proposer);

    expect(await historyOf(name, proposer)).toMatchObject([
      { oldValue: leads.preferredName, newValue: mine.preferredName },
    ]);
  });

  it.each([
    ["someone who sees people's days", true],
    ["a Feature Lead", false],
  ])(
    "tells nothing of a later lead once %s discards the draft over their own lead",
    async (_, seesDays) => {
      const [leads, leading, mine] = [
        await named(),
        await named(),
        await named(),
      ];
      const name = unique("Fictional Feature Team");
      const team = await liveTeam({ name, leadId: leads.id });
      const who = seesDays
        ? await test.signedIn("workforce-administrator")
        : proposer;
      // A role told of later days discards only its private lead over a draft only others made, so
      // the later lead is theirs; a Feature Lead's discard takes the editor's whole draft.
      await changed(
        team,
        { leadId: leading.id, from: later },
        seesDays ? who : editor,
      );
      await ok(
        await change(team, { leadId: mine.id }, who, { publish: false }),
      );

      const { changeSetId } = await ok<{ changeSetId: string }>(
        await discard(team, who),
      );

      for (const reader of [planner, proposer]) {
        expect(JSON.stringify(await historyOf(name, reader))).not.toContain(
          leading.preferredName,
        );
      }

      // And undoing the discard puts back the later lead, still told to nobody else
      const undo = `/api/undo/${changeSetId}`;
      await ok(await send(who, "POST", undo, undefined, { publish: false }));
      for (const reader of [planner, proposer]) {
        expect(JSON.stringify(await historyOf(name, reader))).not.toContain(
          leading.preferredName,
        );
      }
      expect(await teamSeen(team)).toMatchObject({
        leadId: leading.id,
        draft: { leadDay: later },
      });
      // And their own lead is theirs again
      expect(await teamSeen(team, who)).toMatchObject({ leadId: mine.id });
      await ok(await send(who, "POST", "/api/unpublished/discard"));
    },
  );

  it("follows where people's days are kept now, whenever they changed", async () => {
    const leading = await named();
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name });
    await moveTeamDates("general");
    try {
      await changed(team, { leadId: leading.id, from: later });
      expect(await historyOf(name, planner)).not.toEqual([]);
    } finally {
      await moveTeamDates("personal");
    }

    expect(await historyOf(name, planner)).toEqual([]);
  });

  it("tells who fills a planned hire leading a team from today", async () => {
    const filler = await named();
    const name = unique("Fictional Feature Team");
    const hire = await plannedHire({
      stateId: await builtInChoice(test.connection, "hiring-states", "open"),
    });
    await liveTeam({ name, leadId: hire, from: "2026-04-01" });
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

describe("a later lead replaced before submitting", () => {
  it("is told to nobody who can't see dates", async () => {
    // Given a later lead submitted, replaced twice privately by its maker, then submitted
    const [passed, between, chosen] = [
      await named(),
      await named(),
      await named(),
    ];
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name, leadId: await person() });
    const who = await test.signedIn("workforce-administrator");
    await changed(team, { leadId: passed.id, from: later }, who);
    const privately = { publish: false };
    await ok(await change(team, { leadId: between.id }, who, privately));
    await ok(await change(team, { leadId: chosen.id }, who, privately));
    await ok(await send(who, "POST", "/api/unpublished/publish"));

    // Then no reader without dates is told the later lead, nor the lead between
    for (const reader of [proposer, planner]) {
      const told = JSON.stringify(await historyOf(name, reader));
      expect(told).toContain(chosen.preferredName);
      expect(told).not.toContain(passed.preferredName);
      expect(told).not.toContain(between.preferredName);
    }
  });
});

describe("a Feature Lead publishing over a later change", () => {
  it("takes a lead away from today whom a draft takes away later, though the day moves", async () => {
    const leading = await person();
    const team = await liveTeam({ leadId: leading });
    await changed(team, { leadId: null, from: later });
    await approved(team);
    await ok(
      await change(team, { leadId: null }, proposer, { publish: false }),
    );
    await changed(team, { leadId: null, from: "2099-06-01" });
    await approved(team);

    const published = await send(proposer, "POST", "/api/unpublished/publish");
    await approved(team);

    expect(published.json()).toEqual({ total: 1, left: 0 });
    expect(await teamSeen(team)).toMatchObject({ leadId: null });
  });

  it("is asked only about who leads today", async () => {
    // Given a Feature Lead's private change of lead, then a later lead and today's approved since
    const [leadingLater, leadingToday, mine] = [
      await named(),
      await named(),
      await named(),
    ];
    const team = await liveTeam({ leadId: await person() });
    await ok(
      await change(team, { leadId: mine.id }, proposer, { publish: false }),
    );
    await changed(team, { leadId: leadingLater.id, from: later });
    await approved(team);
    await changed(team, { leadId: leadingToday.id });
    await approved(team);

    const asked = await send(proposer, "POST", "/api/unpublished/publish");

    expect(asked.statusCode).toBe(409);
    expect(asked.body).toContain(leadingToday.preferredName);
    expect(asked.body).not.toContain(leadingLater.preferredName);
  });
});

describe("a Feature Lead changing a team a later change waits on", () => {
  const undo = (changeSetId: string | null) =>
    send(proposer, "POST", `/api/undo/${String(changeSetId)}`);

  it("changes nothing by asking for the team as it is today", async () => {
    const [leading, next] = [await person(), await person()];
    const team = await liveTeam({ leadId: leading });
    await changed(team, { leadId: next, from: later });

    expect(await changed(team, { leadId: leading }, proposer)).toBeNull();
    expect((await teamSeen(team))?.draft?.leadDay).toBe(later);
  });

  describe.each([
    ["a later lead waits", true],
    ["none does", false],
  ])("choosing today's lead again after another, where %s", (_, hasLater) => {
    it.each([
      ["alone", false, false, false],
      ["beside their own rename", true, false, false],
      ["beside someone else's submitted rename", false, true, false],
      ["chosen before the rest was submitted", false, false, true],
    ])("leaves no change of lead, %s", async (__, renames, others, isFirst) => {
      const privately = { publish: false };
      const [leads, leading, mine] = [
        await named(),
        await named(),
        await named(),
      ];
      const live = unique("Fictional Feature Team");
      const team = await liveTeam({ name: live, leadId: leads.id });
      const submit = async () => {
        if (hasLater) {
          await changed(team, { leadId: leading.id, from: later });
        }
        if (others) await changed(team, { name: `${live} Renamed` });
      };
      if (!isFirst) await submit();
      const own = renames ? { name: `${live} Mine` } : {};
      const chosen = { ...own, leadId: mine.id };
      await ok(await change(team, chosen, proposer, privately));
      if (isFirst) await submit();

      const answer = await change(
        team,
        { leadId: leads.id },
        proposer,
        privately,
      );
      await ok(answer);

      const listed = await send(proposer, "GET", "/api/unpublished");
      const teams = await send(proposer, "GET", "/api/feature-teams");
      for (const { body } of [answer, listed, teams]) {
        expect(body).not.toContain(leading.id);
      }
      expect(
        listed.json<{ changes: { heldBy?: unknown; discarded?: true }[] }>()
          .changes,
      ).toEqual(
        renames
          ? [
              expect.not.objectContaining({
                heldBy: expect.anything() as unknown,
              }),
            ]
          : [],
      );
      expect(JSON.stringify(await historyOf(live, proposer))).not.toContain(
        leading.preferredName,
      );
      expect(await teamSeen(team, proposer)).toMatchObject({
        leadId: leads.id,
      });
      await ok(await send(proposer, "POST", "/api/unpublished/publish"));
      const { name, leadId, draft } = (await teamSeen(team)) ?? {};
      expect([name, leadId, draft?.leadDay]).toEqual([
        renames ? own.name : others ? `${live} Renamed` : live,
        hasLater ? leading.id : leads.id,
        hasLater ? later : undefined,
      ]);
    });
  });

  // What the Feature Lead is shown of a team: the team, their Private list and their own history, with
  // the people by the names given, so one team can be compared with another. A hold is left out: any
  // lead they choose while a later one waits is held, and names nobody.
  const shownOf = async (team: string, names: ReadonlyMap<string, string>) => {
    const seen = await teamSeen(team, proposer);
    const listed = await send(proposer, "GET", "/api/unpublished");
    const history = await ok<ChangeHistory>(
      await send(proposer, "GET", "/api/changes"),
    );
    const { name, leadId, draft } = seen as NonNullable<typeof seen>;
    const told = {
      team: {
        leadId,
        changed: draft?.changed,
        by: draft?.changedBy,
        isPrivate: draft?.unpublished,
        beneath: draft?.shared,
      },
      listed: listed.json<{ changes: object[] }>().changes.map((one) => ({
        ...one,
        key: "",
        subject: "",
        heldBy: undefined,
      })),
      history: history.entries
        .filter(({ records }) => records.some((one) => one.name === name))
        .map((entry) => ({ ...entry, id: "", madeAt: "", publishedAt: "" })),
    };
    return JSON.parse(
      [...names].reduce(
        (text, [from, to]) => text.replaceAll(from, to),
        JSON.stringify(told).replaceAll(name, "the team"),
      ),
    ) as unknown;
  };

  describe.each([
    ["the one due to lead later", false],
    ["no lead, as is due later", true],
  ])("choosing %s", (_, isRemoval) => {
    it.each([
      ["alone", (): object => ({})],
      ["with a rename", (name: string) => ({ name: `${name} Renamed` })],
    ])("is shown as with no later change, %s", async (__, also) => {
      const privately = { publish: false };
      const steps = async (hasLater: boolean) => {
        const [leads, leading] = [await named(), await named()];
        const live = unique("Fictional Feature Team");
        const names = new Map([
          [live, "the team"],
          [leads.id, "today's"],
          [leads.preferredName, "today's"],
          [leading.id, "the later"],
          [leading.preferredName, "the later"],
        ]);
        const team = await liveTeam({ name: live, leadId: leads.id });
        const leadId = isRemoval ? null : leading.id;
        if (hasLater) await changed(team, { leadId, from: later });
        const shown: [step: string, unknown][] = [];
        const undoOf = async (
          step: string,
          response: Awaited<ReturnType<typeof change>>,
        ) => {
          const { changeSetId } = await ok<{ changeSetId: string }>(response);
          shown.push([step, await shownOf(team, names)]);
          return () =>
            send(
              proposer,
              "POST",
              `/api/undo/${changeSetId}`,
              undefined,
              privately,
            );
        };
        const choose = (asked: object) =>
          change(team, asked, proposer, privately);

        const undo = await undoOf("chosen", await choose({ leadId }));
        await undoOf("undone", await undo());
        await undoOf("chosen again", await choose({ leadId }));
        await undoOf("today's again", await choose({ leadId: leads.id }));
        await undoOf("chosen last", await choose({ leadId, ...also(live) }));
        const restore = await undoOf(
          "discarded",
          await discard(team, proposer),
        );
        await undoOf("restored", await restore());
        await ok(await send(proposer, "POST", "/api/unpublished/discard"));
        return shown;
      };

      const without = await steps(false);
      expect(await steps(true)).toEqual(without);
    });
  });

  it.each([true, false])(
    "submits a rename without the lead chosen with it and taken back, a later one waiting: %s",
    async (hasLater) => {
      const [leads, leading] = [await named(), await named()];
      const live = unique("Fictional Feature Team");
      const team = await liveTeam({ name: live, leadId: leads.id });
      const asked = { leadId: leading.id };
      if (hasLater) await changed(team, { ...asked, from: later });
      const name = `${live} Renamed`;
      const privately = { publish: false };
      await ok(await change(team, { ...asked, name }, proposer, privately));
      await ok(await change(team, { leadId: leads.id }, proposer, privately));
      await ok(await send(proposer, "POST", "/api/unpublished/publish"));

      // The team is named as its draft names it only to those who see the draft
      expect([
        ...(await historyOf(live, planner)),
        ...(await historyOf(name, planner)),
      ]).toEqual([]);
      expect((await teamSeen(team))?.name).toBe(name);
    },
  );

  it("is held alike whomever they choose, and told nothing of whom it waits for", async () => {
    const [leading, another] = [await person(), await person()];
    const team = await liveTeam({ leadId: await person() });
    await changed(team, { leadId: leading, from: later });
    const holds: unknown[] = [];
    for (const leadId of [leading, another, null]) {
      await ok(await change(team, { leadId }, proposer, { publish: false }));
      const listed = await send(proposer, "GET", "/api/unpublished");
      const { changes } = listed.json<{
        changes: { heldBy?: { names: string[] } }[];
      }>();
      holds.push(changes.map(({ heldBy }) => heldBy?.names));
    }

    expect(holds).toEqual([[[]], [[]], [[]]]);
  });

  it("tells who leads today once someone who sees the days brings it forward, and them only that the day changed", async () => {
    const [leads, leading] = [await named(), await named()];
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name, leadId: leads.id });
    await changed(team, { leadId: leading.id, from: later });
    const before = await historyOf(name, editor);
    await changed(team, { leadId: leading.id });

    expect(await historyOf(name, planner)).toMatchObject([
      { oldValue: leads.preferredName, newValue: leading.preferredName },
    ]);
    expect(await historyOf(name, editor)).toEqual(before);
  });

  it.each([true, false])(
    "changes nothing by asking for today's lead, once a later one (%s) has left",
    async (hasLater) => {
      const [leads, leading] = [await named(), await named()];
      const team = await liveTeam({ leadId: leads.id });
      if (hasLater) {
        await changed(team, { leadId: leading.id, from: later });
        await endDated(leading.id, "2024-12-31");
      }

      const asked = { leadId: leads.id };
      expect(await changed(team, asked, proposer)).toBeNull();
      expect((await send(proposer, "GET", "/api/unpublished")).json()).toEqual({
        changes: [],
      });
    },
  );

  it("undoes their own change of lead, putting back the later one", async () => {
    const [leading, mine] = [await person(), await person()];
    const team = await liveTeam();
    await changed(team, { leadId: leading, from: later });
    const made = await changed(team, { leadId: mine }, proposer);

    await ok(await undo(made));

    expect((await teamSeen(team))?.draft).toMatchObject({ leadDay: later });
  });

  it("puts back a later lead they discarded under a role that sees the days", async () => {
    const both = await test.signedIn("workforce-administrator");
    const roleId = await findStartingRole(test.connection, "feature-lead");
    await test.connection.insert(userRoles).values({ userId: both.id, roleId });
    const leading = await person();
    const team = await liveTeam();
    await changed(team, { leadId: leading, from: later }, both);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, both),
    );
    const switched = await send(both, "PUT", "/api/session/role", { roleId });
    expect(switched.statusCode, switched.body).toBe(204);

    await ok(await send(both, "POST", `/api/undo/${changeSetId}`));

    expect(await teamSeen(team)).toMatchObject({
      leadId: leading,
      draft: { leadDay: later },
    });
  });
});

describe("who changed a team's draft", () => {
  it("counts its maker, though whom they made lead has yet to start since", async () => {
    const leading = await person();
    const team = await liveTeam();
    await changed(team, { leadId: leading }, proposer);
    await personChanged(leading, { startDate: "2099-01-01" });

    await ok(await discard(team, proposer));

    expect((await teamSeen(team))?.draft).toBeUndefined();
  });
});

describe("a Feature Lead choosing a lead", () => {
  it("may have a planned hire lead before a later change of lead, told nothing of it", async () => {
    const leading = await person();
    const team = await liveTeam();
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
    const team = await liveTeam();
    await changed(team, { leadId: leading, from: later });
    await approved(team);
    const hire = await plannedHire();
    await ok(await change(team, { leadId: hire, from: later }, proposer));

    const response = await approve(team);

    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toContain("no longer fits");
  });
});
