// SPDX-License-Identifier: Apache-2.0

// Tests for a manager's timeline, against a migrated PostgreSQL server: the direct reports who joined
// and left their team, and the members who joined and left feature teams they led then, grouped by
// day and shown under each line's class.

import {
  accessHistory,
  featureTeamLeads,
  featureTeamMemberships,
  featureTeams,
  people,
  reportingLines,
} from "@fathom/db";
import type { Timeline, TimelineChange, TimelineValue } from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { personalReader, unique } from "./test-app.ts";
import {
  closeFillTests,
  editor,
  person,
  send,
  startFillTests,
  test,
} from "./test-fills.ts";

beforeAll(startFillTests);

afterAll(closeFillTests);

const planned = "2099-03-01";

const recordOf = (value: TimelineValue | undefined) =>
  typeof value === "object" && value !== null ? value : undefined;

// A manager's changes of the field given, by day: the first person named, the part and how many
// others, as a reader sees them.
async function changesOf(
  managerId: string,
  field: TimelineChange["field"],
  who: { cookie: string } = editor,
) {
  const response = await send(who, "GET", `/api/people/${managerId}/timeline`);
  expect(response.statusCode, response.body).toBe(200);
  return response.json<Timeline>().days.flatMap(({ day, changes }) =>
    changes
      .filter((change) => change.field === field)
      .map(({ value, part, others, team }) => ({
        day,
        name: recordOf(value)?.name,
        part,
        others,
        team: team?.id,
      })),
  );
}

// A manager with three reports from 2021, one of whom moves to another manager in 2022, one leaving
// in 2023, and one planned to move later.
async function team() {
  const manager = await person({ preferredName: unique("Fictional Mara") });
  const other = await person({ preferredName: unique("Fictional Otto") });
  const [ana, ben, cai] = await Promise.all(
    ["Fictional Ana", "Fictional Ben", "Fictional Cai"].map((name) =>
      person({ preferredName: unique(name), isManager: false }),
    ),
  );
  const names = async (id: string) =>
    String(
      (
        await test.connection
          .select({ name: people.preferredName })
          .from(people)
          .where(eq(people.id, id))
      )[0]?.name,
    );
  await test.connection.insert(reportingLines).values([
    ...[ana, ben, cai].map((personId) => ({
      personId: String(personId),
      managerId: manager,
      fromDate: "2021-01-04",
    })),
    { personId: String(ana), managerId: other, fromDate: "2022-03-07" },
    { personId: String(cai), managerId: other, fromDate: planned },
  ]);
  await test.connection
    .update(people)
    .set({ endDate: "2023-06-30" })
    .where(eq(people.id, String(ben)));
  return {
    manager,
    ana: await names(String(ana)),
    ben: await names(String(ben)),
    cai: await names(String(cai)),
  };
}

describe("a manager's timeline", () => {
  it("lists the reports who joined their team together as one, and each who left", async () => {
    const { manager, ana, ben, cai } = await team();

    expect(await changesOf(manager, "reports")).toEqual([
      {
        day: "2021-01-04",
        name: ana,
        part: "added",
        others: 2,
        team: undefined,
      },
      {
        day: "2022-03-07",
        name: ana,
        part: "removed",
        others: undefined,
        team: undefined,
      },
      {
        day: "2023-06-30",
        name: ben,
        part: "removed",
        others: undefined,
        team: undefined,
      },
      {
        day: planned,
        name: cai,
        part: "removed",
        others: undefined,
        team: undefined,
      },
    ]);
  });

  it("records a view of planned reorganizations when a report's planned move shows", async () => {
    const { manager } = await team();
    const reader = await test.signedIn("engineering-director");

    await changesOf(manager, "reports", reader);

    const viewed = await test.connection
      .select({ id: accessHistory.id })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, reader.id),
          eq(accessHistory.action, "reorganizations-viewed"),
        ),
      );
    expect(viewed).toHaveLength(1);
  });

  it("leaves out a report's planned move for a reader who doesn't see future reorganizations", async () => {
    const { manager } = await team();
    const reader = await test.signedIn(personalReader);

    const days = (await changesOf(manager, "reports", reader)).map(
      ({ day }) => day,
    );

    expect(days).toContain("2022-03-07");
    expect(days).not.toContain(planned);
    const viewed = await test.connection
      .select({ id: accessHistory.id })
      .from(accessHistory)
      .where(
        and(
          eq(accessHistory.actorId, reader.id),
          eq(accessHistory.action, "reorganizations-viewed"),
        ),
      );
    expect(viewed).toEqual([]);
  });

  it("lists the members who joined and left a feature team on the days the person led it", async () => {
    const lead = await person({ preferredName: unique("Fictional Lea") });
    const member = await person({ preferredName: unique("Fictional Mo") });
    const [created] = await test.connection
      .insert(featureTeams)
      .values({ name: unique("Fictional Search") })
      .returning({ id: featureTeams.id });
    const teamId = String(created?.id);
    await test.connection.insert(featureTeamMemberships).values([
      { teamId, personId: lead, member: true, fromDate: "2021-01-04" },
      { teamId, personId: member, member: true, fromDate: "2021-02-01" },
      { teamId, personId: member, member: false, fromDate: "2021-06-01" },
      { teamId, personId: member, member: true, fromDate: "2023-05-01" },
    ]);
    await test.connection.insert(featureTeamLeads).values([
      { teamId, leadId: lead, fromDate: "2021-01-04" },
      { teamId, leadId: null, fromDate: "2022-01-03" },
    ]);

    const members = await changesOf(lead, "members");

    expect(members).toEqual([
      {
        day: "2021-02-01",
        name: expect.stringMatching(/^Fictional Mo/u) as string,
        part: "added",
        others: undefined,
        team: teamId,
      },
      {
        day: "2021-06-01",
        name: expect.stringMatching(/^Fictional Mo/u) as string,
        part: "removed",
        others: undefined,
        team: teamId,
      },
    ]);
  });
});
