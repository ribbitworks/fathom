// SPDX-License-Identifier: Apache-2.0

// Integration tests for feature teams month by month: the monthly grid of the teams people's
// allocations put them on.

import { type TeamMonths } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ok, personalReader, unique } from "./test-app.ts";
import {
  test,
  editor,
  planner,
  chartOnly,
  startFeatureTeamTests,
  closeFeatureTeamTests,
  send,
  person,
  accessRecords,
  liveTeam,
  liveRow,
  onTeam,
} from "./test-feature-teams.ts";

beforeAll(startFeatureTeamTests);

afterAll(closeFeatureTeamTests);

describe("feature teams month by month", () => {
  const monthsOf = async (from: string, to: string, who = editor) =>
    ok<TeamMonths>(
      await send(who, "GET", `/api/feature-teams/months?from=${from}&to=${to}`),
    );

  const rowOf = async (id: string, from: string, to: string, who = editor) =>
    (await monthsOf(from, to, who)).people.find((one) => one.id === id);

  it("sends each month's managers only to those who see Confidential data, since later lines are future reorganizations", async () => {
    await onTeam(await liveTeam(), { personId: await person() });
    const manager = await test.signedIn(personalReader);
    const read = await monthsOf("2026-05", "2026-07", manager);
    expect(read.people.length).toBeGreaterThan(0);
    expect(read.people.every((one) => one.managers === undefined)).toBe(true);
    expect(
      (await monthsOf("2026-05", "2026-07")).people.every(
        (one) => one.managers !== undefined,
      ),
    ).toBe(true);
  });

  it("is given to readers who do not see Personal details", async () => {
    const response = await send(
      planner,
      "GET",
      "/api/feature-teams/months?from=2025-01&to=2025-03",
    );
    expect(response.statusCode).toBe(200);
  });

  it("is given to readers who see Personal details without seeing people", async () => {
    const reader = await test.signedIn(["feature-teams:view", "personal:view"]);
    const response = await send(
      reader,
      "GET",
      "/api/feature-teams/months?from=2025-01&to=2025-03",
    );
    expect(response.statusCode).toBe(200);
  });

  it("lists the months asked for and the live teams, with their colours", async () => {
    const id = await liveTeam();
    const coloured = await send(
      editor,
      "PUT",
      `/api/feature-teams/${id}/colour`,
      { colour: "teal" },
    );
    expect(coloured.statusCode).toBe(204);

    const read = await monthsOf("2025-01", "2025-03");

    expect(read.months).toEqual(["2025-01", "2025-02", "2025-03"]);
    expect(read.teams.find((team) => team.id === id)).toEqual({
      id,
      name: (await liveRow(id))?.name,
      colour: "teal",
    });
  });

  it("puts someone on a team in each month an allocation to its work holds a share", async () => {
    const member = await person();
    const id = await liveTeam({ from: "2025-01-15" });
    await onTeam(
      id,
      { personId: member },
      {
        from: "2025-02-01",
        until: "2025-03-01",
      },
    );

    expect((await rowOf(member, "2025-01", "2025-03"))?.teams).toEqual({
      "2025-02": [id],
    });
  });

  it("names each person's manager today, and none for someone without one", async () => {
    const preferredName = unique("Fictional Manager");
    const manager = await person({ preferredName, isManager: true });
    const report = await person({ managerId: manager });
    const top = await person();

    const read = await monthsOf("2025-01", "2025-01");
    const find = (id: string) => read.people.find((one) => one.id === id);

    expect(find(report)?.manager).toEqual({
      id: manager,
      name: preferredName,
    });
    expect(find(top)?.manager).toBeNull();
  });

  it("sends a person's rename, as People tells it, to readers who see people", async () => {
    const renamed = await person();
    const name = unique("Fictional Person");
    await ok(
      await send(editor, "PATCH", `/api/people/${renamed}`, {
        preferredName: name,
      }),
    );

    expect(
      (await rowOf(renamed, "2025-01", "2025-01", planner))?.rename,
    ).toEqual({
      name,
      draft: {
        action: "changed",
        changed: ["name"],
        live: { name: expect.any(String) as string },
        state: "waiting",
      },
    });
    expect(
      (await rowOf(renamed, "2025-01", "2025-01", chartOnly))?.rename,
    ).toBeUndefined();
  });

  it("sends a private rename to its maker alone", async () => {
    const renamed = await person();
    const name = unique("Fictional Person");
    await ok(
      await send(
        editor,
        "PATCH",
        `/api/people/${renamed}`,
        { preferredName: name },
        { publish: false },
      ),
    );

    expect((await rowOf(renamed, "2025-01", "2025-01"))?.rename).toEqual({
      name,
      draft: {
        action: "changed",
        changed: ["name"],
        live: { name: expect.any(String) as string },
        state: "waiting",
        unpublished: true,
      },
    });
    expect(
      (await rowOf(renamed, "2025-01", "2025-01", planner))?.rename,
    ).toBeUndefined();
  });

  describe("for readers who see Personal details", () => {
    it("records viewing them in the access history", async () => {
      const reader = await test.signedIn("workforce-administrator");

      await monthsOf("2025-01", "2025-01", reader);

      expect(await accessRecords("personal-viewed", reader.id)).toHaveLength(1);
    });
  });

  it("refuses a range of months the query does not allow", async () => {
    expect(
      (
        await send(
          editor,
          "GET",
          "/api/feature-teams/months?from=2025-03&to=2025-01",
        )
      ).statusCode,
    ).toBe(400);
  });
});
