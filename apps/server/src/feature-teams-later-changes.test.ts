// SPDX-License-Identifier: Apache-2.0

// Integration tests that who leads a feature team from a later day is told to roles that don't see
// people's days only once the day comes: in the change history, on publishing, and in refusals.

import { sessions, userRoles } from "@fathom/db";
import { type ChangeHistory } from "@fathom/shared";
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
import { findStartingRole } from "./data/roles.ts";
import { builtInChoice, errorOf, ok, unique, type User } from "./test-app.ts";
import {
  accessRecords,
  approve,
  approved,
  approver,
  change,
  changed,
  closeFeatureTeamTests,
  discard,
  editor,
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

// A change another's waiting draft holds stays private, so none is left for the next test to submit.
afterEach(async () => {
  await ok(await send(proposer, "POST", "/api/unpublished/discard"));
});

const later = "2099-02-01";

const named = async () => {
  const preferredName = unique("Fictional Person");
  return { preferredName, id: await person({ preferredName }) };
};

// What a reader is told of a team's lead, across its whole history.
const historyOf = async (team: string, who: User) =>
  (await ok<ChangeHistory>(await send(who, "GET", "/api/changes"))).entries
    .flatMap(({ records }) => records)
    .filter((record) => record.kind === "feature-team" && record.name === team)
    .flatMap(({ action, fields }) => (action === "created" ? [] : fields))
    .filter(({ field }) => field === "leadId");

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
      await changed(team, { leadId: leading.id, from: later });
      const who = seesDays
        ? await test.signedIn("workforce-administrator")
        : proposer;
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
      await ok(await send(who, "POST", `/api/undo/${changeSetId}`));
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

describe("undoing a discard made over one's own lead", () => {
  // Discards the team's draft over another lead chosen privately, and returns how to undo it.
  const discardedOverOwn = async (team: string, who: User) => {
    await ok(
      await change(team, { leadId: await person() }, who, { publish: false }),
    );
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, who),
    );
    return async () => {
      await ok(await send(who, "POST", `/api/undo/${changeSetId}`));
      await ok(await send(who, "POST", "/api/unpublished/discard"));
    };
  };

  it("puts back a planned hire submitted to lead later, on its day", async () => {
    const team = await liveTeam();
    await changed(team, { leadId: await plannedHire(), from: later });
    const before = await teamSeen(team);
    expect(before?.draft).toMatchObject({ hireLeadDay: later });

    const undo = await discardedOverOwn(
      team,
      await test.signedIn("workforce-administrator"),
    );
    await undo();

    const { leadId, draft } = (await teamSeen(team)) ?? {};
    expect([leadId, draft?.hireLeadDay]).toEqual([before?.leadId, later]);
  });

  it("tells nothing of a later lead whom the discarder had moved to today", async () => {
    const [leads, leading] = [await named(), await named()];
    const name = unique("Fictional Feature Team");
    const team = await liveTeam({ name, leadId: leads.id });
    await changed(team, { leadId: leading.id, from: later });
    const who = await test.signedIn("workforce-administrator");
    await ok(
      await change(team, { leadId: leading.id }, who, { publish: false }),
    );

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, who),
    );
    const discarded = await historyOf(name, proposer);
    await ok(await send(who, "POST", `/api/undo/${changeSetId}`));

    expect([discarded, await historyOf(name, proposer)]).toEqual([[], []]);
    expect((await teamSeen(team))?.draft).toMatchObject({ leadDay: later });
    const mine = (await teamSeen(team, who))?.draft;
    expect(mine).toMatchObject({ unpublished: true });
    expect(mine).not.toHaveProperty("leadDay");
    await ok(await send(who, "POST", "/api/unpublished/discard"));
  });

  // What a Feature Lead with a lead or a name of their own over another's submitted rename is told as they
  // discard the draft, undo that, and the draft is rejected, with a later lead waiting in it or not.
  const toldThroughout = async (
    field: "leadId" | "name",
    isLeadLater: boolean,
  ) => {
    const leading = await named();
    const team = await liveTeam({ leadId: await person() });
    const name = unique("Fictional Renamed Team");
    if (isLeadLater) await changed(team, { leadId: leading.id, from: later });
    await changed(team, { name });
    const privately = { publish: false };
    const mine =
      field === "leadId"
        ? { leadId: await person() }
        : { name: `${name} Again` };
    await ok(await change(team, mine, proposer, privately));
    const told = async () => {
      const seen = await teamSeen(team, proposer);
      const { entries } = await ok<ChangeHistory>(
        await send(proposer, "GET", "/api/changes"),
      );
      const history = entries
        .flatMap(({ records }) => records)
        .filter((record) => JSON.stringify(record).includes(name));
      expect(JSON.stringify([seen, history])).not.toContain(
        leading.preferredName,
      );
      const { changed: fields, changedBy, editors, shared } = seen?.draft ?? {};
      return {
        draft: { fields, changedBy, editors, sharedBy: shared?.changedBy },
        history: history.map((record) =>
          record.kind === "feature-team"
            ? [record.action, record.fields.map(({ field }) => field)]
            : record.kind,
        ),
      };
    };
    const makers = async () => (await teamSeen(team))?.draft?.changedBy;
    const [before, madeBy] = [await told(), await makers()];

    const answer = await discard(team, proposer);
    expect(answer.body).not.toContain(leading.preferredName);
    const { changeSetId } = await ok<{ changeSetId: string }>(answer);
    const discarded = await told();
    // Only the later lead still waits, and it is still its maker's
    expect((await teamSeen(team))?.draft?.editors).toEqual(
      isLeadLater ? ["Fictional User 1"] : undefined,
    );
    const undo = `/api/undo/${changeSetId}`;
    await ok(await send(proposer, "POST", undo, undefined, privately));
    const undone = await told();
    expect(await makers()).toEqual(madeBy);

    await ok(await reject(team));
    const { draft: rejected } = await told();
    for (const who of [proposer, editor]) {
      await ok(await send(who, "POST", "/api/unpublished/discard"));
    }
    return { before, discarded, undone, rejected };
  };

  it.each(["leadId", "name"] as const)(
    "leaves another's submitted rename theirs under one's own %s, as it would with no later lead",
    async (field) => {
      const without = await toldThroughout(field, false);

      expect(await toldThroughout(field, true)).toEqual(without);
      expect(without.undone.draft).toEqual(without.before.draft);
      expect(without.rejected.fields).toEqual([field]);
    },
  );

  it("answers that there is no draft to discard where only a later lead waits", async () => {
    const team = await liveTeam();
    await changed(team, { leadId: await person(), from: later });

    expect(errorOf(await discard(team, proposer))).toBe(
      "This feature team has no draft.",
    );
  });

  it("keeps a rename, and tells of no later lead, once one's own choice of lead is undone and the rest submitted", async () => {
    const [leads, leading] = [await named(), await named()];
    const team = await liveTeam({ leadId: leads.id });
    await changed(team, { leadId: leading.id, from: later });
    const name = unique("Fictional Renamed Team");
    const privately = { publish: false };
    await ok(await change(team, { name }, proposer, privately));
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await change(team, { leadId: await person() }, proposer, privately),
    );

    const undo = `/api/undo/${changeSetId}`;
    await ok(await send(proposer, "POST", undo, undefined, privately));

    const undone = await teamSeen(team, proposer);
    expect(undone).toMatchObject({ name, leadId: leads.id });
    expect(undone?.draft).toMatchObject({ changed: ["name"] });
    await ok(await send(proposer, "POST", "/api/unpublished/publish"));
    expect(JSON.stringify(await teamSeen(team, proposer))).not.toContain(
      leading.id,
    );
    // And the rename is submitted beside the later lead, still from its day and its maker's
    expect(await teamSeen(team)).toMatchObject({
      name,
      leadId: leading.id,
      draft: {
        leadDay: later,
        changedBy: { name: "Fictional User 3", leadId: "Fictional User 1" },
      },
    });
  });

  it("keeps the later lead's day through a Feature Lead's own rename, discarded, undone and submitted", async () => {
    const team = await liveTeam();
    await changed(team, { leadId: await person(), from: later });
    const name = unique("Fictional Renamed Team");
    await ok(await change(team, { name }, proposer, { publish: false }));

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, proposer),
    );
    await ok(await send(proposer, "POST", `/api/undo/${changeSetId}`));
    await ok(await send(proposer, "POST", "/api/unpublished/publish"));

    expect(await teamSeen(team)).toMatchObject({
      name,
      draft: { leadDay: later },
    });
    expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
  });

  it("records in the access history whose day the discard took and the undo put back", async () => {
    const leading = await person();
    const team = await liveTeam();
    await changed(team, { leadId: leading, from: later });
    const who = await test.signedIn("workforce-administrator");
    const recorded = async () =>
      (await accessRecords("personal-changed", who.id, leading)).length;

    await ok(
      await change(team, { leadId: await person() }, who, { publish: false }),
    );
    const before = await recorded();

    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(team, who),
    );
    const discarded = await recorded();
    await ok(await send(who, "POST", `/api/undo/${changeSetId}`));
    const undone = await recorded();

    expect([discarded - before, undone - discarded]).toEqual([1, 2]);
    await ok(await send(who, "POST", "/api/unpublished/discard"));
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

describe("a Feature Lead discarding a team's draft", () => {
  // What someone who sees people's days is shown of a team and its draft.
  const shown = async (team: string) => {
    const seen = await teamSeen(team);
    const { changed: fields, leadDay } = seen?.draft ?? {};
    return { name: seen?.name, leadId: seen?.leadId, fields, leadDay };
  };

  it.each([
    ["starts leading", false, (one: string) => ({ leadId: one })],
    ["stops leading", true, () => ({ leadId: null })],
  ] as const)(
    "keeps who %s later, and discards the rest",
    async (_, leadsNow, asked) => {
      const moving = await person();
      const team = await liveTeam({ leadId: leadsNow ? moving : null });
      await changed(team, { ...asked(moving), from: later });
      const before = await shown(team);
      await changed(team, { name: unique("Fictional Renamed") }, proposer);

      await ok(await discard(team, proposer));

      expect(await shown(team)).toEqual(before);
    },
  );

  it("keeps a later change of lead, though they chose another lead", async () => {
    const [leading, mine] = [await person(), await person()];
    const team = await liveTeam({ leadId: leading });
    await changed(team, { leadId: null, from: later });
    const before = await shown(team);
    await changed(team, { leadId: mine }, proposer);

    await ok(await discard(team, proposer));

    expect(await shown(team)).toEqual(before);
  });

  it("keeps the later part where another made it, giving nothing back", async () => {
    // Given the editor's later lead and rename, and the Feature Lead's lead of today
    const team = await liveTeam();
    await changed(team, { leadId: await person(), from: later });
    await changed(team, { name: unique("Fictional Renamed") });
    const { leadId, leadDay } = await shown(team);
    await changed(team, { leadId: await person() }, proposer);

    // When the Feature Lead discards the draft
    await ok(await discard(team, proposer));

    // Then the later lead stays waiting, and nothing goes back to the editor
    expect(await shown(team)).toMatchObject({ leadId, leadDay });
    const { changes } = await ok<{ changes: unknown[] }>(
      await send(editor, "GET", "/api/unpublished"),
    );
    expect(changes).toEqual([]);
  });

  it.each([
    ["an unpublished change of lead", true],
    ["an unpublished removal of the team", false],
  ] as const)("keeps who leads later under %s", async (_, changesLead) => {
    const leading = await person();
    const team = await liveTeam();
    await changed(team, { leadId: leading, from: later });
    const before = await shown(team);
    const url = `/api/feature-teams/${team}`;
    await ok(
      changesLead
        ? await change(team, { leadId: await person() }, proposer, {
            publish: false,
          })
        : await send(editorWithoutDays, "DELETE", url, undefined, {
            publish: false,
          }),
    );

    const who = changesLead ? proposer : editorWithoutDays;
    await ok(await send(who, "DELETE", `${url}/draft`));

    expect(await shown(team)).toEqual(before);
  });

  it("discards all of it where nothing in it is from later", async () => {
    const team = await liveTeam();
    await changed(team, { name: unique("Fictional Renamed") });
    await changed(team, { leadId: await person() }, proposer);

    await ok(await discard(team, proposer));

    // The rename goes back to the editor who made it, privately
    expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
    expect((await teamSeen(team))?.draft).toMatchObject({
      unpublished: true,
      changed: ["name"],
    });
    await send(editor, "POST", "/api/unpublished/discard");
  });

  it("stays rejected where it stands when the Feature Lead doesn't see another's later day in it", async () => {
    const team = await liveTeam();
    await changed(team, { leadId: await person(), from: later });
    await changed(team, { name: unique("Fictional Renamed") }, proposer);
    await ok(await reject(team));
    // The Feature Lead, who doesn't see the later day, gets nothing back and isn't sent the draft
    expect((await teamSeen(team, proposer))?.draft).toBeUndefined();
    expect((await send(proposer, "GET", "/api/unpublished")).json()).toEqual({
      changes: [],
    });
    expect((await teamSeen(team))?.draft).toMatchObject({
      state: "rejected",
    });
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
