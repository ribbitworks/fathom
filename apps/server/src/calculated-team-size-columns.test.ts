// SPDX-License-Identifier: Apache-2.0

// Tests for Calculated team size and Calculated end date columns against a migrated PostgreSQL
// server: added with their calculation, refused where an input is of the wrong kind or table, and
// never working from themselves, nor published with another editor's drafts, nor brought back by a
// discard or an undo, so they would.

import { named } from "@fathom/shared";
import type { Field } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, startTestApp, type TestApp, unique } from "./test-app.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

const add = async (
  cookie: string,
  table: string,
  type: string,
  more: object = {},
): Promise<Field> =>
  (
    await ok<{ field: Field }>(
      await test.request(cookie, "POST", `/api/${table}/columns`, {
        name: unique(`Fictional ${type}`),
        type,
        visibility: "general",
        ...more,
      }),
      201,
    )
  ).field;

const tried = (
  cookie: string,
  table: string,
  type: string,
  calculation: object,
) =>
  test.request(cookie, "POST", `/api/${table}/columns`, {
    name: unique("Fictional Team"),
    type,
    visibility: "general",
    calculation,
  });

const refused = (
  response: Awaited<ReturnType<TestApp["request"]>>,
  message: string,
) => {
  expect(response.statusCode, response.body).toBe(400);
  expect(errorOf(response)).toBe(message);
};

const featureLead = () => test.signedIn("feature-lead");
const projectManager = () => test.signedIn("project-manager");

// A Date and an Effort column, an end date from them for a fixed team of 2, and a team size from
// the same start to that end date or to today.
const teamAndEndDate = async (cookie: string, endsOn: "finish" | "today") => {
  const kickOff = await add(cookie, "proposals", "date");
  const effort = await add(cookie, "proposals", "effort");
  const finish = await add(cookie, "proposals", "calculated_end_date", {
    calculation: {
      start: { column: kickOff.id },
      effort: { column: effort.id },
      team: { people: 2 },
    },
  });
  const needed = await add(cookie, "proposals", "calculated_team_size", {
    calculation: {
      start: { column: kickOff.id },
      end: endsOn === "finish" ? { column: finish.id } : { today: true },
      effort: { column: effort.id },
    },
  });
  return { kickOff, effort, finish, needed };
};

describe("a Calculated team size", () => {
  it("runs from a feature's own cycles and months, for its own Effort", async () => {
    const { cookie } = await featureLead();
    const calculation = {
      start: { column: "startCycle" },
      end: { column: "neededBy" },
      effort: { column: "estimateHours" },
    };
    const field = await add(cookie, "features", "calculated_team_size", {
      calculation,
    });
    expect(field).toMatchObject({ type: "calculated_team_size", calculation });
  });

  it("runs from a proposal's Date columns, for its Effort column", async () => {
    const { cookie } = await projectManager();
    const kickOff = await add(cookie, "proposals", "date");
    const delivery = await add(cookie, "proposals", "date");
    const effort = await add(cookie, "proposals", "effort");
    const field = await add(cookie, "proposals", "calculated_team_size", {
      calculation: {
        start: { column: kickOff.id },
        end: { column: delivery.id },
        effort: { column: effort.id },
      },
    });
    expect(field.type).toBe("calculated_team_size");
  });

  it("refuses an effort that isn't an Effort column", async () => {
    const { cookie } = await projectManager();
    const kickOff = await add(cookie, "proposals", "date");
    const hours = await add(cookie, "proposals", "number");
    refused(
      await tried(cookie, "proposals", "calculated_team_size", {
        start: { column: kickOff.id },
        end: { today: true },
        effort: { column: hours.id },
      }),
      "Effort needs to be an Effort column.",
    );
    const projectKickOff = await add(cookie, "projects", "date");
    refused(
      await tried(cookie, "projects", "calculated_team_size", {
        start: { column: projectKickOff.id },
        end: { today: true },
        effort: { column: "estimateHours" },
      }),
      "Effort needs to be an Effort column.",
    );
  });

  it("takes a proposal's own Effort", async () => {
    const { cookie } = await projectManager();
    const kickOff = await add(cookie, "proposals", "date");
    const response = await tried(cookie, "proposals", "calculated_team_size", {
      start: { column: kickOff.id },
      end: { today: true },
      effort: { column: "estimateHours" },
    });
    expect(response.statusCode, response.body).toBe(201);
  });

  it("refuses a feature's own cycle on a table without one", async () => {
    const { cookie } = await projectManager();
    const effort = await add(cookie, "proposals", "effort");
    refused(
      await tried(cookie, "proposals", "calculated_team_size", {
        start: { column: "startCycle" },
        end: { today: true },
        effort: { column: effort.id },
      }),
      "Start needs to be a date, month or cycle column.",
    );
  });
});

describe("a Calculated end date", () => {
  it("works from a start, an Effort column and a Number column or a fixed team", async () => {
    const { cookie } = await projectManager();
    const kickOff = await add(cookie, "proposals", "date");
    const effort = await add(cookie, "proposals", "effort");
    const team = await add(cookie, "proposals", "number");
    for (const size of [{ column: team.id }, { people: 3 }]) {
      const field = await add(cookie, "proposals", "calculated_end_date", {
        calculation: {
          start: { column: kickOff.id },
          effort: { column: effort.id },
          team: size,
        },
      });
      expect(field.calculation).toMatchObject({ team: size });
    }
  });

  it("refuses a team size that isn't a Number or Calculated team size column", async () => {
    const { cookie } = await projectManager();
    const kickOff = await add(cookie, "proposals", "date");
    const effort = await add(cookie, "proposals", "effort");
    refused(
      await tried(cookie, "proposals", "calculated_end_date", {
        start: { column: kickOff.id },
        effort: { column: effort.id },
        team: { column: kickOff.id },
      }),
      "Team size needs to be a Number or Calculated team size column.",
    );
  });

  it("refuses a team size that works from the end date itself", async () => {
    // Given an end date, and a team size that runs to it
    const { cookie } = await projectManager();
    const { kickOff, effort, finish, needed } = await teamAndEndDate(
      cookie,
      "finish",
    );

    // When the end date's team size is changed to that team size
    const changed = await test.request(
      cookie,
      "PUT",
      `/api/proposals/columns/${finish.id}`,
      {
        name: finish.name,
        type: "calculated_end_date",
        visibility: "general",
        calculation: {
          start: { column: kickOff.id },
          effort: { column: effort.id },
          team: { column: needed.id },
        },
      },
    );

    // Then it's refused, as it would work from itself
    refused(changed, `${named(finish.name)} can't use itself.`);
  });

  it("refuses publishing a draft that, with another editor's published draft, works from itself", async () => {
    // Given a live end date and a live team size, on fixed inputs
    const { cookie } = await projectManager();
    const { kickOff, effort, finish, needed } = await teamAndEndDate(
      cookie,
      "today",
    );
    await test.approveLists();

    // When one editor drafts the team size to end on the end date, another, before it's published,
    // drafts the end date's team to be that team size, and both publish
    const other = await projectManager();
    const held = (who: string, field: Field, calculation: object) =>
      test.request(
        who,
        "PUT",
        `/api/proposals/columns/${field.id}`,
        {
          name: field.name,
          type: field.type,
          visibility: "general",
          calculation,
        },
        { publish: false },
      );
    await ok(
      await held(cookie, needed, {
        start: { column: kickOff.id },
        end: { column: finish.id },
        effort: { column: effort.id },
      }),
    );
    await ok(
      await held(other.cookie, finish, {
        start: { column: kickOff.id },
        effort: { column: effort.id },
        team: { column: needed.id },
      }),
    );
    await ok(await test.request(cookie, "POST", "/api/unpublished/publish"));
    const published = await test.request(
      other.cookie,
      "POST",
      "/api/unpublished/publish",
    );

    // Then the second is refused, as the end date would work from itself
    expect(published.statusCode, published.body).toBe(409);
    expect(errorOf(published)).toBe(
      `The column ${named(finish.name)}: ${named(finish.name)} can't use itself.`,
    );
  });
});

describe("a loop brought back", () => {
  // A live team size running to a live end date, and an editor's change of each, unpublished or
  // published as asked: the team size to end today, then the end date to take that team size. No
  // loop while the team size's change stands.
  const live = async () => {
    const { cookie } = await projectManager();
    const { kickOff, effort, finish, needed } = await teamAndEndDate(
      cookie,
      "finish",
    );
    await test.approveLists();
    const change = (
      who: string,
      field: Field,
      calculation: object,
      publish = true,
    ) =>
      test.request(
        who,
        "PUT",
        `/api/proposals/columns/${field.id}`,
        {
          name: field.name,
          type: field.type,
          visibility: "general",
          calculation,
        },
        { publish },
      );
    const endsToday = (who: string, publish = true) =>
      change(
        who,
        needed,
        {
          start: { column: kickOff.id },
          end: { today: true },
          effort: { column: effort.id },
        },
        publish,
      );
    const takesNeeded = (who: string, publish = true) =>
      change(
        who,
        finish,
        {
          start: { column: kickOff.id },
          effort: { column: effort.id },
          team: { column: needed.id },
        },
        publish,
      );
    return { cookie, needed, finish, endsToday, takesNeeded };
  };

  const drafted = async () => {
    const columns = await live();
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await columns.endsToday(columns.cookie),
    );
    await ok(await columns.takesNeeded(columns.cookie));
    return { ...columns, endsTodayIn: changeSetId };
  };

  const refusedNaming = (
    response: Awaited<ReturnType<TestApp["request"]>>,
    { needed, finish }: { needed: Field; finish: Field },
    prefix = "",
  ) => {
    expect(response.statusCode, response.body).toBe(409);
    expect(errorOf(response)).toBe(
      `${prefix}${named(finish.name)} uses ${named(needed.name)}, so change or discard ${named(finish.name)} first.`,
    );
  };

  it("refuses discarding a draft whose live column would then work from itself", async () => {
    // Given the team size's draft, without which the two would work from each other
    const columns = await drafted();

    // When the team size's draft is discarded
    const discarded = await test.request(
      columns.cookie,
      "DELETE",
      `/api/proposals/columns/${columns.needed.id}/draft`,
    );

    // Then it's refused, naming the end date whose draft closes the loop
    refusedNaming(discarded, columns);
  });

  it("refuses undoing a draft so its column would work from itself", async () => {
    // Given the team size's draft, without which the two would work from each other
    const columns = await drafted();

    // When the change that drafted it is undone
    const undone = await test.request(
      columns.cookie,
      "POST",
      `/api/undo/${columns.endsTodayIn}`,
    );

    // Then it's refused, naming the end date whose draft closes the loop
    refusedNaming(undone, columns);
  });

  it("refuses discarding one unpublished change so a column would work from itself", async () => {
    // Given both changes, unpublished
    const columns = await live();
    await ok(await columns.endsToday(columns.cookie, false));
    await ok(await columns.takesNeeded(columns.cookie, false));

    // When the team size's change alone is discarded
    const discarded = await test.request(
      columns.cookie,
      "POST",
      "/api/unpublished/discard",
      { drafts: { columns: [columns.needed.id] } },
    );

    // Then it's refused, naming the end date whose change closes the loop
    refusedNaming(discarded, columns);
  });

  it("refuses discarding a draft once another's published draft would loop, changing nothing", async () => {
    // Given the team size's published draft, and another editor's published end date taking it
    const columns = await live();
    await ok(await columns.endsToday(columns.cookie));
    const other = await projectManager();
    await ok(await columns.takesNeeded(other.cookie));

    // When the team size's editor discards its draft
    const discarded = await test.request(
      columns.cookie,
      "DELETE",
      `/api/proposals/columns/${columns.needed.id}/draft`,
      undefined,
      { publish: false },
    );

    // Then the discard is refused, naming the end date, and leaves nothing to submit
    refusedNaming(discarded, columns, "");
    const left = await test.request(columns.cookie, "GET", "/api/unpublished");
    expect(left.json<{ changes: unknown[] }>().changes).toEqual([]);
  });

  it("refuses approving a draft that leaves a loop live while the draft breaking it waits", async () => {
    // Given both drafts, waiting
    const columns = await drafted();

    // When the end date's draft alone is approved
    const { cookie } = await test.signedIn("engineering-director");
    const approved = await test.request(
      cookie,
      "POST",
      "/api/drafts/approval",
      {
        columns: [columns.finish.id],
      },
    );

    // Then it's refused, as the end date would work from itself once live
    expect(approved.statusCode, approved.body).toBe(400);
    expect(errorOf(approved)).toContain(
      `${named(columns.finish.name)} can't use itself.`,
    );
  });
});
