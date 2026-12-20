// SPDX-License-Identifier: Apache-2.0

// Integration tests for deciding feature teams' drafts: approving, rejecting, discarding and
// resubmitting them, and publishing and discarding unpublished changes.

import { featureTeamLeads, features, plannedHires } from "@fathom/db";
import { type Unpublished } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  builtInChoice,
  errorOf,
  ok,
  testPosition,
  unique,
} from "./test-app.ts";
import {
  test,
  editor,
  approver,
  proposer,
  approverWithoutPersonal,
  planner,
  today,
  startFeatureTeamTests,
  closeFeatureTeamTests,
  send,
  approve,
  approved,
  reject,
  person,
  accessRecords,
  drafted,
  liveTeam,
  change,
  changed,
  remove,
  discard,
  rejectedWhereItStands,
  resubmit,
  teamSeen,
  liveRow,
  leads,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

describe("discarding and resubmitting a team's draft", () => {
  it("checks again what names a team whose rejected removal is sent again or approved", async () => {
    // Given a live team whose removal an Approver rejected, which a feature names since
    const id = await liveTeam();
    await ok(await remove(id));
    await rejectedWhereItStands(id);
    const feature = unique("Fictional Feature");
    const statusId = await builtInChoice(test.connection, "feature-statuses");
    await test.connection
      .insert(features)
      .values({ name: feature, featureTeamId: id, statusId });
    const named = `The feature ${feature} uses this feature team, so this feature team can't be removed while it does.`;

    // When the removal is sent again, it is refused
    const resent = await resubmit(id);
    expect(resent.statusCode).toBe(409);
    expect(errorOf(resent)).toBe(named);

    // And when it was sent again before the feature named the team, approving it is refused
    await test.connection.delete(features).where(eq(features.name, feature));
    await ok(await resubmit(id));
    await test.connection
      .insert(features)
      .values({ name: feature, featureTeamId: id, statusId });
    const approving = await approve(id);
    expect(approving.statusCode).toBe(409);
    expect(errorOf(approving)).toBe(named);
    await test.connection.delete(features).where(eq(features.name, feature));
  });

  it("puts a changed team back as it is live", async () => {
    const name = unique("Fictional Feature Team");
    const id = await liveTeam({ name });
    await changed(id, { name: unique("Fictional Renamed Team") }, proposer);

    await ok(await discard(id, proposer));

    expect(await teamSeen(id)).toMatchObject({ name });
    expect((await teamSeen(id))?.draft).toBeUndefined();
  });

  it("takes out a team only drafted to be added", async () => {
    const { id } = await drafted();
    await ok(await discard(id));
    expect(await teamSeen(id)).toBeUndefined();
  });

  it("keeps a team drafted to be removed", async () => {
    const id = await liveTeam();
    await ok(await remove(id));
    await ok(await discard(id));
    expect((await teamSeen(id))?.draft).toBeUndefined();
  });

  it("is refused for a team with no draft", async () => {
    const id = await liveTeam();
    const response = await discard(id);
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe("This feature team has no draft.");
  });

  it("resubmits a rejected draft", async () => {
    const lead = await person();
    const id = await liveTeam();
    await changed(id, { leadId: lead });
    await rejectedWhereItStands(id);

    await ok(await resubmit(id, proposer));

    expect((await teamSeen(id))?.draft).toMatchObject({ state: "waiting" });
    expect((await teamSeen(id))?.draft).not.toHaveProperty("reason");
  });

  it("is refused for a draft that is not rejected", async () => {
    const { id } = await drafted();
    const response = await resubmit(id);
    expect(response.statusCode).toBe(409);
    expect(errorOf(response)).toBe("Only a rejected draft can be resubmitted.");
  });

  it("is resent by a proposer when the draft renames a live team", async () => {
    const id = await liveTeam();
    await changed(id, { name: unique("Fictional Renamed Team") });
    await rejectedWhereItStands(id);

    await ok(await resubmit(id, proposer));
  });

  it("is resent by a proposer when the draft adds a team or changes only its lead", async () => {
    const { id: adding } = await drafted({}, proposer);
    await rejectedWhereItStands(adding);
    await ok(await resubmit(adding, proposer));

    const lead = await person();
    const id = await liveTeam();
    await changed(id, { leadId: lead }, proposer);
    await rejectedWhereItStands(id);
    await ok(await resubmit(id, proposer));
  });

  it("records the rejection cleared from a draft of someone who has not started as Personal", async () => {
    const starting = await person({ startDate: "2099-01-01" });
    const id = await liveTeam();
    await changed(id, { leadId: starting });
    await rejectedWhereItStands(id);

    await ok(await resubmit(id));

    const cleared = (await test.historyOf(id)).filter(
      ({ field, newValue }) => field === "rejected" && newValue === null,
    );
    expect(cleared.map(({ tier }) => tier)).toEqual(["personal"]);
  });

  it("resubmits a draft holding when its lead changes only by someone who edits Personal details", async () => {
    const lead = await person();
    const id = await liveTeam();
    await changed(id, { leadId: lead, from: "2025-01-01" });
    await rejectedWhereItStands(id);
    const manager = await test.signedIn("engineering-manager");

    expect((await resubmit(id, manager)).statusCode).toBe(403);
    await ok(await resubmit(id));
  });
});

describe("approving a team's draft", () => {
  it("adds the team with its lead from today", async () => {
    const lead = await person();
    const name = unique("Fictional Feature Team");
    const { id } = await drafted({ name, leadId: lead });

    await approved(id);

    expect(await liveRow(id)).toMatchObject({ name });
    expect(await leads(id)).toEqual([
      { leadId: lead, leadPlannedHireId: null, fromDate: today },
    ]);
    expect((await teamSeen(id))?.draft).toBeUndefined();
  });

  it("renames the team and changes its lead", async () => {
    const lead = await person();
    const id = await liveTeam();
    const name = unique("Fictional Renamed Team");
    await changed(id, { name, leadId: lead });

    await approved(id);

    expect(await liveRow(id)).toMatchObject({ name });
    expect(await leads(id)).toEqual([
      { leadId: lead, leadPlannedHireId: null, fromDate: today },
    ]);
  });

  it("replaces a planned hire leading the team from the same day with the person approved", async () => {
    // Given a team a planned hire leads from today
    const lead = await person();
    const id = await liveTeam();
    const hire = randomUUID();
    await test.connection.insert(plannedHires).values({
      id: hire,
      temporaryNumber: 960_001,
      positionId: testPosition,
      stateId: await builtInChoice(test.connection, "hiring-states", "open"),
    });
    await test.connection
      .delete(featureTeamLeads)
      .where(eq(featureTeamLeads.teamId, id));
    await test.connection
      .insert(featureTeamLeads)
      .values({ teamId: id, leadPlannedHireId: hire, fromDate: today });

    // When a person is approved as its lead from today
    await changed(id, { leadId: lead });
    await approved(id);

    // Then the person alone leads it from today
    expect(
      await test.connection
        .select({
          leadId: featureTeamLeads.leadId,
          leadPlannedHireId: featureTeamLeads.leadPlannedHireId,
        })
        .from(featureTeamLeads)
        .where(eq(featureTeamLeads.teamId, id)),
    ).toEqual([{ leadId: lead, leadPlannedHireId: null }]);
  });

  it("is approved without a day by an Approver who does not see Personal details", async () => {
    const lead = await person();
    const { id } = await drafted({ leadId: lead });
    await approved(id, approverWithoutPersonal);
    expect(await liveRow(id)).toBeDefined();
  });

  it("needs an Approver who sees Personal details when it holds when its lead changes", async () => {
    const lead = await person();
    const { id } = await drafted({ leadId: lead, from: "2025-01-01" });

    const response = await approve(id, approverWithoutPersonal);

    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(
      "A draft here holds details this role can't see, so an Approver who sees them must decide it.",
    );
    expect(await liveRow(id)).toBeUndefined();
  });

  it("is refused to an Approver who does not see Personal details when it changes someone who has not started, and not when it renames a team with them", async () => {
    const starting = await person({ startDate: "2099-01-01" });
    const adding = await liveTeam();
    await changed(adding, { leadId: starting });

    const response = await approve(adding, approverWithoutPersonal);
    expect(response.statusCode).toBe(403);
    expect(errorOf(response)).toBe(
      "A draft here holds details this role can't see, so an Approver who sees them must decide it.",
    );
    expect((await reject(adding, approverWithoutPersonal)).statusCode).toBe(
      403,
    );

    await approved(adding);
    await changed(adding, { name: unique("Fictional Renamed Team") });
    await approved(adding, approverWithoutPersonal);
  });

  it("is marked, for an Approver who does not see Personal details, when it renames a team and gives it a lead who has not started", async () => {
    const starting = await person({ startDate: "2099-01-01" });
    const id = await liveTeam();
    await changed(id, {
      name: unique("Fictional Renamed Team"),
      leadId: starting,
    });

    expect(
      (await teamSeen(id, approverWithoutPersonal))?.draft?.holdsUnseen,
    ).toBe(true);
    expect((await teamSeen(id, approver))?.draft).not.toHaveProperty(
      "holdsUnseen",
    );
  });

  it("records the access history of the lead whose day it makes", async () => {
    const lead = await person();
    const { id } = await drafted({ leadId: lead, from: "2025-01-01" });
    const before = await accessRecords("personal-changed", approver.id, lead);

    await approved(id);

    expect(
      await accessRecords("personal-changed", approver.id, lead),
    ).toHaveLength(before.length + 1);
  });

  it("is refused to an Approver who does not see people", async () => {
    const { id } = await drafted();
    const other = await test.signedIn([
      "feature-teams:view",
      "feature-teams:approve",
    ]);
    expect((await approve(id, other)).statusCode).toBe(403);
  });

  it("is refused to an Approver who does not approve feature teams", async () => {
    const { id } = await drafted();
    const other = await test.signedIn([
      "people:view",
      "feature-teams:view",
      "people:approve",
    ]);
    expect((await approve(id, other)).statusCode).toBe(403);
  });

  it("is refused for a rejected draft, which is back with its maker", async () => {
    const { id } = await drafted();
    await ok(await reject(id));
    expect((await approve(id)).statusCode).toBe(404);
    expect(await liveRow(id)).toBeUndefined();
  });

  it("answers a team with no draft as not found", async () => {
    const id = await liveTeam();
    const response = await approve(id);
    expect(response.statusCode).toBe(404);
    expect(errorOf(response)).toBe(
      "A feature team here no longer has a draft. Refresh to see the latest.",
    );
  });

  it("approves it while someone else is changing the team, unpublished", async () => {
    const id = await liveTeam();
    const name = unique("Fictional Renamed Team");
    await changed(id, { name });
    const other = await test.signedIn("workforce-administrator");
    await ok(
      await change(id, { name: unique("Fictional Private") }, other, {
        publish: false,
      }),
    );

    await ok(await approve(id));
    expect((await teamSeen(id, planner))?.name).toBe(name);
    await ok(await send(other, "POST", "/api/unpublished/discard"));
  });
});

describe("rejecting a team's draft", () => {
  it("rejects it with a reason, recording the rejection once", async () => {
    const { id } = await drafted();

    await ok(await reject(id));
    expect((await reject(id)).statusCode).toBe(404);

    expect((await teamSeen(id))?.draft).toMatchObject({
      state: "rejected",
      reason: "Fictional reason",
    });
    const rejections = (await test.historyOf(id)).filter(
      ({ field }) => field === "rejected",
    );
    expect(rejections).toHaveLength(1);
  });

  it("records the rejection of a draft holding only when its lead changes as Personal", async () => {
    const first = await person();
    const second = await person();
    const id = await liveTeam({ leadId: first });
    await changed(id, { leadId: second, from: "2099-03-01" });

    await ok(await reject(id));

    const [rejection] = (await test.historyOf(id)).filter(
      ({ field }) => field === "rejected",
    );
    expect(rejection?.tier).toBe("personal");
  });

  it("is refused to an Approver who does not see when its lead changes, when the draft holds it", async () => {
    const lead = await person();
    const { id } = await drafted({ leadId: lead, from: "2025-01-01" });
    expect((await reject(id, approverWithoutPersonal)).statusCode).toBe(403);
    expect((await teamSeen(id))?.draft?.state).toBe("waiting");
  });
});

describe("a draft rejected for changing someone who has not started", () => {
  it("is recorded as Personal", async () => {
    const starting = await person({ startDate: "2099-01-01" });
    const id = await liveTeam();
    await changed(id, { leadId: starting });

    await ok(await reject(id));

    const [rejection] = (await test.historyOf(id)).filter(
      ({ field }) => field === "rejected",
    );
    expect(rejection?.tier).toBe("personal");
  });
});

describe("unpublished changes to teams", () => {
  const unpublished = { publish: false };

  it("are seen only by their maker until published, named by the team", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const name = unique("Fictional Unpublished Team");
    const { id } = await drafted({ name }, maker, unpublished);

    expect(await teamSeen(id, planner)).toBeUndefined();
    const { changes } = await ok<Unpublished>(
      await send(maker, "GET", "/api/unpublished"),
    );
    expect(changes).toContainEqual(
      expect.objectContaining({ subject: `the feature team ${name}` }),
    );

    await ok(await send(maker, "POST", "/api/unpublished/publish"));
    expect((await teamSeen(id, planner))?.draft?.state).toBe("waiting");
  });

  it("are listed by the team's name for a team drafted to be removed", async () => {
    const maker = await test.signedIn("workforce-administrator");
    const name = unique("Fictional Removed Team");
    const id = await liveTeam({ name });
    await ok(await remove(id, maker, unpublished));

    const { changes } = await ok<Unpublished>(
      await send(maker, "GET", "/api/unpublished"),
    );

    expect(changes).toContainEqual(
      expect.objectContaining({ subject: `the feature team ${name}` }),
    );
    await ok(await send(maker, "POST", "/api/unpublished/discard"));
  });

  it("are discarded, leaving teams added gone, and teams changed and removed as they were", async () => {
    const maker = await test.signedIn("feature-lead");
    const lead = await person();
    const name = unique("Fictional Feature Team");
    const changing = await liveTeam({ name });
    const removing = await liveTeam();
    const { id: adding } = await drafted({}, maker, unpublished);
    await ok(await change(changing, { leadId: lead }, maker, unpublished));
    const lister = await test.signedIn("workforce-administrator");
    await ok(await remove(removing, lister, unpublished));

    await ok(await send(maker, "POST", "/api/unpublished/discard"));
    await ok(await send(lister, "POST", "/api/unpublished/discard"));

    expect(await teamSeen(adding, maker)).toBeUndefined();
    expect(await teamSeen(changing, maker)).toMatchObject({
      name,
      leadId: null,
    });
    expect((await teamSeen(changing, maker))?.draft).toBeUndefined();
    expect((await teamSeen(removing, lister))?.draft).toBeUndefined();
  });

  it("are discarded back to the published draft of a team", async () => {
    const lead = await person();
    const id = await liveTeam();
    const name = unique("Fictional Published Name");
    await changed(id, { name });
    await ok(await change(id, { leadId: lead }, editor, unpublished));

    await ok(await send(editor, "POST", "/api/unpublished/discard"));

    expect(await teamSeen(id)).toMatchObject({ name, leadId: null });
    expect((await teamSeen(id))?.draft?.unpublished).toBeUndefined();
  });

  it("record the access history when discarded with the days they gave", async () => {
    const lead = await person();
    const maker = await test.signedIn("workforce-administrator");
    await drafted({ leadId: lead, from: "2025-01-01" }, maker, unpublished);
    const before = await accessRecords("personal-changed", maker.id, lead);

    await ok(await send(maker, "POST", "/api/unpublished/discard"));

    expect(
      await accessRecords("personal-changed", maker.id, lead),
    ).toHaveLength(before.length + 1);
  });

  it("are published by those who edit feature teams", async () => {
    const { id } = await drafted({}, proposer, unpublished);
    await ok(await send(proposer, "POST", "/api/unpublished/publish"));
    expect((await teamSeen(id, planner))?.draft?.unpublished).toBeUndefined();
  });
});
