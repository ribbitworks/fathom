// SPDX-License-Identifier: Apache-2.0

// Integration tests for undoing changes to feature teams and for their change history, including
// undoing the discard of a removal while a feature names the team.

import { features } from "@fathom/db";
import { type ChangeHistory } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { builtInChoice, errorOf, ok, unique, type User } from "./test-app.ts";
import {
  test,
  editor,
  datedProposer,
  planner,
  chartOnly,
  startFeatureTeamTests,
  closeFeatureTeamTests,
  send,
  approved,
  reject,
  rejectedWhereItStands,
  person,
  personChanged,
  accessRecords,
  drafted,
  liveTeam,
  changed,
  remove,
  discard,
  resubmit,
  teamSeen,
  moveTeamDates,
  endDated,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

describe("a team a feature names", () => {
  it.each([
    ["names the feature to a role that sees features", ["features:view"], true],
    ["names no feature to a role that can't see features", [], false],
  ] as const)(
    "is not drafted to be removed again by undoing the discard of its removal, and %s",
    async (_case, more, named) => {
      const maker = await test.signedIn([
        "people:view",
        "feature-teams:edit",
        ...more,
      ]);
      const team = await liveTeam();
      await ok(await remove(team, maker));
      const { changeSetId } = await ok<{ changeSetId: string }>(
        await send(maker, "DELETE", `/api/feature-teams/${team}/draft`),
      );
      const feature = unique("Fictional Feature");
      await test.connection.insert(features).values({
        name: feature,
        featureTeamId: team,
        statusId: await builtInChoice(test.connection, "feature-statuses"),
      });
      const undone = await send(maker, "POST", `/api/undo/${changeSetId}`);
      expect(undone.statusCode).toBe(409);
      expect(errorOf(undone)).toBe(
        `${named ? `The feature ${feature}` : "A feature"} uses this feature team, so this feature team can't be removed while it does.`,
      );
    },
  );
});

describe("undoing a change to a team", () => {
  const undo = (changeSetId: string | null, who = editor) =>
    send(who, "POST", `/api/undo/${String(changeSetId)}`);

  it("takes out a team its change drafted to add", async () => {
    const { id, changeSetId } = await drafted();
    await ok(await undo(changeSetId));
    expect(await teamSeen(id)).toBeUndefined();
  });

  it("puts back the lead a change drafted", async () => {
    const lead = await person();
    const id = await liveTeam({ leadId: lead });
    const changeSetId = await changed(id, { leadId: await person() });

    await ok(await undo(changeSetId));

    expect(await teamSeen(id)).toMatchObject({ leadId: lead });
    expect((await teamSeen(id))?.draft).toBeUndefined();
  });

  it("puts back a team its change drafted to remove", async () => {
    const id = await liveTeam();
    const { changeSetId } = await ok<{ changeSetId: string }>(await remove(id));
    await ok(await undo(changeSetId));
    expect((await teamSeen(id))?.draft).toBeUndefined();
  });

  it("is refused once the name it puts back is another team's", async () => {
    // Given a team only drafted to be added, discarded, and its name then taken
    const name = unique("Fictional Feature Team");
    const { id } = await drafted({ name });
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(id),
    );
    await liveTeam({ name: name.toLowerCase() });

    // When the discard is undone
    const response = await undo(changeSetId);

    // Then it is refused, and the team stays gone
    expect(response.statusCode).toBe(409);
    expect(await teamSeen(id)).toBeUndefined();
  });

  it("is refused once a lead it puts back is no longer someone the actor may see", async () => {
    const lead = await person();
    const maker = await test.signedIn("feature-lead");
    const id = await liveTeam();
    await changed(id, { leadId: lead }, maker);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(id, maker),
    );
    await personChanged(lead, { startDate: "2099-01-01" });

    expect((await undo(changeSetId, maker)).statusCode).toBe(409);
  });

  it("is made by a proposer to bring back a discarded draft adding a team", async () => {
    const maker = await test.signedIn("feature-lead");
    const { id } = await drafted({}, maker);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await discard(id, maker),
    );
    expect(await teamSeen(id)).toBeUndefined();

    await ok(await undo(changeSetId, maker));

    expect((await teamSeen(id, maker))?.draft?.action).toBe("created");
  });

  it("is made by a proposer for a change of lead", async () => {
    const maker = await test.signedIn("feature-lead");
    const id = await liveTeam({ leadId: await person() });
    const removed = await changed(id, { leadId: null }, maker);

    await ok(await undo(removed, maker));

    expect((await teamSeen(id))?.draft).toBeUndefined();
  });

  it("is made by a proposer for a change of lead from a later month", async () => {
    const member = await person();
    const maker = datedProposer;
    const id = await liveTeam();
    const led = await changed(
      id,
      { leadId: member, from: "2026-08-01" },
      maker,
    );

    await ok(await undo(led, maker));

    expect((await teamSeen(id))?.draft).toBeUndefined();
  });

  it("is refused to a proposer who sees the days, putting back an earlier one they can't choose", async () => {
    const lead = await person({ startDate: "2026-01-01" });
    const id = await liveTeam();
    await changed(id, { leadId: lead, from: "2026-03-01" });
    const replaced = await changed(
      id,
      { leadId: await person() },
      datedProposer,
    );

    expect((await undo(replaced, datedProposer)).statusCode).toBe(403);
  });

  // A refusal would say there was a day to someone who may not see it.
  it("puts back any day for a proposer who doesn't see the days", async () => {
    const lead = await person({ startDate: "2026-01-01" });
    const maker = await test.signedIn("feature-lead");
    const id = await liveTeam();
    await changed(id, { leadId: lead, from: "2026-03-01" });
    const replaced = await changed(id, { leadId: await person() }, maker);

    await ok(await undo(replaced, maker));

    expect((await teamSeen(id))?.draft?.leadDay).toBe("2026-03-01");
  });

  it("records the access history of the lead whose day it puts back", async () => {
    const lead = await person();
    const id = await liveTeam();
    const dated = await changed(id, { leadId: lead, from: "2025-01-01" });
    const before = await accessRecords("personal-changed", editor.id, lead);

    await ok(await undo(dated));

    expect(
      await accessRecords("personal-changed", editor.id, lead),
    ).toHaveLength(before.length + 1);
  });

  it("is refused to its maker once they no longer edit feature teams", async () => {
    const maker = await test.signedIn("feature-lead");
    const { changeSetId } = await drafted({}, maker);
    await test.holdOnly(maker.id, ["people:view", "feature-teams:view"]);
    expect((await undo(changeSetId, maker)).statusCode).toBe(403);
  });
});

describe("the change history of a team", () => {
  async function recordOf(changeSetId: string | null, who: User) {
    const { entries } = await ok<ChangeHistory>(
      await send(who, "GET", "/api/changes"),
    );
    return entries
      .find((entry) => entry.id === changeSetId)
      ?.records.find((record) => record.kind === "feature-team");
  }

  const valueOf = (
    record: Awaited<ReturnType<typeof recordOf>>,
    field: string,
  ) => record?.fields.find((one) => one.field === field)?.newValue;

  it("names the team and its lead", async () => {
    const lead = await person({ preferredName: unique("Fictional Lead") });
    const id = await liveTeam();
    const name = String((await teamSeen(id))?.name);
    const changeSetId = await changed(id, { leadId: lead });
    const leadName = (
      await ok<{ people: { id: string; preferredName: string }[] }>(
        await send(editor, "GET", "/api/people"),
      )
    ).people.find((one) => one.id === lead)?.preferredName;

    const record = await recordOf(changeSetId, planner);

    expect(record?.name).toBe(name);
    expect(valueOf(record, "leadId")).toBe(leadName);
  });

  it("hides the day a lead takes over from readers once those days move out of their sight", async () => {
    const holdsDays = async (changeSetId: string | null) =>
      (await recordOf(changeSetId, planner))?.fields.some(
        ({ field }) => field === "leadFrom",
      ) === true;
    // Given
    const member = await person();
    const id = await liveTeam();
    await moveTeamDates("general");
    let changeSetId: string | null;
    try {
      changeSetId = await changed(id, {
        leadId: member,
        from: "2025-02-03",
      });
      expect(await holdsDays(changeSetId)).toBe(true);
    } finally {
      // When
      await moveTeamDates("personal");
    }
    // Then
    expect(await holdsDays(changeSetId)).toBe(false);
  });

  it("shows nothing of a draft making someone who has not started lead to readers who do not see Personal details", async () => {
    const starting = await person({ startDate: "2099-01-01" });
    const id = await liveTeam();
    const changeSetId = await changed(id, { leadId: starting });

    expect(await recordOf(changeSetId, planner)).toBeUndefined();
    const edited = await recordOf(changeSetId, editor);
    expect(valueOf(edited, "leadId")).toEqual(expect.any(String));
  });

  it("drops only the lead field when the name is also changed, to readers who do not see Personal details", async () => {
    const starting = await person({ startDate: "2099-01-01" });
    const id = await liveTeam();
    const changeSetId = await changed(id, {
      leadId: starting,
      name: unique("Fictional Renamed"),
    });

    const seen = await recordOf(changeSetId, planner);

    expect(seen?.fields.map(({ field }) => field)).toEqual(["name"]);
  });

  it("hides a resubmission of a draft that only makes someone who has not started lead, whose rejection was recorded as Personal", async () => {
    const starting = await person({ startDate: "2099-01-01" });
    const id = await liveTeam();
    await changed(id, { leadId: starting });
    await rejectedWhereItStands(id);

    const resent = (await ok<{ changeSetId: string }>(await resubmit(id)))
      .changeSetId;

    expect(await recordOf(resent, planner)).toBeUndefined();
  });

  it("shows nothing of a change making only someone not started lead, with the rejection it clears, to readers who do not see Personal details", async () => {
    // Given a rejected draft everyone sees
    const starting = await person({ startDate: "2099-01-01" });
    const id = await liveTeam();
    await changed(id, { name: unique("Fictional Renamed") });
    await ok(await reject(id));

    // When someone not started is made lead too, clearing the rejection
    const adding = await changed(id, { leadId: starting });

    // Then those who do not see Personal details see nothing of that change
    expect(await recordOf(adding, planner)).toBeUndefined();
    expect(await recordOf(adding, editor)).toBeDefined();
  });

  it("hides a rejection naming someone who has since left from readers who do not see Personal details", async () => {
    // Given a draft making someone current lead, rejected, which every reader sees
    const member = await person();
    const id = await liveTeam();
    await changed(id, { leadId: member });
    const rejection = (await ok<{ changeSetId: string }>(await reject(id)))
      .changeSetId;
    expect(await recordOf(rejection, planner)).toBeDefined();

    // When they leave
    await endDated(member, "2021-01-01");

    // Then the rejection, whose reason may name them, is hidden from those who don't see them
    expect(await recordOf(rejection, planner)).toBeUndefined();
    expect(await recordOf(rejection, editor)).toBeDefined();
  });

  it("hides a rejection naming someone made lead in an earlier save of its draft, once they have left", async () => {
    // Given a draft making someone lead, then renaming the team in a second save, rejected
    const first = await person();
    const id = await liveTeam();
    await changed(id, { leadId: first });
    await changed(id, { name: unique("Fictional Renamed") });
    const rejection = (await ok<{ changeSetId: string }>(await reject(id)))
      .changeSetId;
    expect(await recordOf(rejection, planner)).toBeDefined();

    // When the first leaves
    await endDated(first, "2021-01-01");

    // Then the rejection is hidden from those who don't see them
    expect(await recordOf(rejection, planner)).toBeUndefined();
    expect(await recordOf(rejection, editor)).toBeDefined();
  });

  it("keeps hiding a rejection naming someone who has left once its draft is submitted again and approved", async () => {
    // Given a draft making someone lead, rejected, then submitted again and approved
    const member = await person();
    const id = await liveTeam();
    await changed(id, { leadId: member });
    const rejection = (await ok<{ changeSetId: string }>(await reject(id)))
      .changeSetId;
    await ok(
      await send(editor, "POST", "/api/unpublished/publish", {
        drafts: { featureTeams: [id] },
      }),
    );
    await approved(id);

    // When they leave
    await endDated(member, "2021-01-01");

    // Then the rejection is still hidden from those who don't see them
    expect(await recordOf(rejection, planner)).toBeUndefined();
    expect(await recordOf(rejection, editor)).toBeDefined();
  });

  it("shows a rejection of a later draft that names no one, though an earlier approved draft made someone lead who has left", async () => {
    // Given a draft making someone lead, approved, then a draft renaming the team, rejected
    const member = await person();
    const id = await liveTeam();
    await changed(id, { leadId: member });
    await approved(id);
    await changed(id, { name: unique("Fictional Renamed") });
    const rejection = (await ok<{ changeSetId: string }>(await reject(id)))
      .changeSetId;

    // When the one made lead earlier leaves
    await endDated(member, "2021-01-01");

    // Then the rejection, which can't name them, is still shown
    expect(await recordOf(rejection, planner)).toBeDefined();
  });

  it("shows a reader who does not see people only approved changes", async () => {
    const member = await person();
    const name = unique("Fictional Feature Team");
    const { id, changeSetId } = await drafted({
      name,
      leadId: member,
      from: "2025-01-01",
    });

    expect(await recordOf(changeSetId, chartOnly)).toBeUndefined();
    await approved(id);
    const { entries } = await ok<ChangeHistory>(
      await send(chartOnly, "GET", "/api/changes"),
    );
    const record = entries
      .flatMap((entry) => entry.records)
      .find((one) => one.name === name);
    expect(record).toBeDefined();
    expect(record?.draft).toBe(false);
  });

  it("names nobody who has not started to a reader who sees feature teams but not People", async () => {
    const preferredName = unique("Fictional Starter");
    const starting = await person({ preferredName, startDate: "2099-01-01" });
    const id = await liveTeam();
    const changeSetId = await changed(id, { leadId: starting });
    const reader = await test.signedIn("product-manager");

    const seen = await recordOf(changeSetId, reader);

    expect(JSON.stringify(seen ?? null)).not.toContain(preferredName);
  });

  it("labels a team with its approved name, not a name only drafted, for a reader who does not see people", async () => {
    const name = unique("Fictional Feature Team");
    const id = await liveTeam({ name });
    const renamed = unique("Fictional Renamed Team");
    await changed(id, { name: renamed });

    const { entries } = await ok<ChangeHistory>(
      await send(chartOnly, "GET", "/api/changes"),
    );
    const names = entries
      .flatMap((entry) => entry.records)
      .map((record) => record.name);

    expect(names).toContain(name);
    expect(names).not.toContain(renamed);
  });

  it("names a team by its approved name in an approved change, and by its drafted name in a draft", async () => {
    // Given a feature moved, with approval, from one team to another, and the first team then
    // drafted to be renamed
    const director = await test.signedIn("engineering-director");
    const search = unique("Fictional Search");
    const from = await liveTeam({ name: search });
    const to = await liveTeam();
    const platform = String((await teamSeen(to))?.name);
    const name = unique("Fictional Feature");
    const { ids } = await ok<{ ids: string[] }>(
      await send(director, "POST", "/api/features", {
        records: [{ name, featureTeamId: from }],
      }),
      201,
    );
    const feature = String(ids[0]);
    const approveFeature = () =>
      send(director, "POST", "/api/drafts/approval", {
        records: [{ type: "feature", id: feature }],
      });
    await ok(await approveFeature());
    await ok(
      await send(director, "PUT", `/api/features/${feature}`, {
        name,
        featureTeamId: to,
      }),
    );
    const { changeSetId: moved } = await ok<{ changeSetId: string }>(
      await approveFeature(),
    );
    const renamed = unique("Fictional Search and Discovery");
    const renaming = await changed(from, { name: renamed });

    // When the Feature Lead reads the history
    const { entries } = await ok<ChangeHistory>(
      await send(await test.signedIn("feature-lead"), "GET", "/api/changes"),
    );
    const recordIn = (changeSetId: string | null, kind: string) =>
      entries
        .find((entry) => entry.id === changeSetId)
        ?.records.find((record) => record.kind === kind);

    // Then the approved move names the team as approved, and the draft renaming it its new name
    const team = recordIn(moved, "feature")?.fields.find(
      (field) => field.field === "featureTeamId",
    );
    expect(team).toMatchObject({ oldValue: search, newValue: platform });
    expect(recordIn(renaming, "feature-team")?.name).toBe(renamed);
  });

  it("is seen with the org chart", async () => {
    const { changeSetId } = await drafted();
    const reader = await test.signedIn(["plan:view"]);
    expect(await recordOf(changeSetId, reader)).toBeUndefined();
    expect(await recordOf(changeSetId, planner)).toBeDefined();
  });
});
