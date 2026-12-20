// SPDX-License-Identifier: Apache-2.0

// Tests for calculated columns against a migrated PostgreSQL server: added with their calculation
// and kept once approved, refused where it names a column of the wrong type or table, or gives the
// same value on every row, never given a value, and the columns they use kept while they do; and the
// working days every reader is sent with the session.

import { named } from "@fathom/shared";
import type { Field } from "@fathom/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, ok, startTestApp, type TestApp, unique } from "./test-app.ts";
import { changedSince } from "./data/undo-records.ts";
import { addedColumnTests, type ColumnKind } from "./test-added-columns.ts";

let test: TestApp;

beforeAll(async () => {
  test = await startTestApp();
});

afterAll(async () => {
  await test.close();
});

// Only the columns these tests add are used, so their values' details are left empty.
const kind = (type: "date" | "duration", name: string): ColumnKind => ({
  type,
  map: "days",
  name,
  value: null,
  changed: null,
  inHistory: null,
  changedInHistory: null,
  noneInHistory: null,
  stored: { column: "date", value: null },
});

const dates = addedColumnTests(() => test, kind("date", "Fictional Award"));
const lengths = addedColumnTests(() => test, {
  ...kind("duration", "Fictional Kick-off After"),
  settings: { unit: "wk" },
});
const { send, editor, addedId } = dates;

const calculated = async (
  cookie: string,
  type: string,
  calculation: object,
  table = "people",
) =>
  send(cookie, "POST", `/api/${table}/columns`, {
    name: unique("Fictional Kick-off"),
    type,
    visibility: "general",
    calculation,
  });

const discardedCalculatedDate = async () => {
  const { cookie } = await editor();
  const award = await dates.column(cookie);
  await test.approveLists();
  const { field } = await ok<{ field: Field }>(
    await calculated(cookie, "calculated_date", {
      start: { column: award.id },
      add: { length: { amount: 2, unit: "wk" } },
    }),
    201,
  );
  const { changeSetId } = await ok<{ changeSetId: string }>(
    await send(cookie, "DELETE", `/api/people/columns/${field.id}/draft`),
  );
  return { cookie, award, field, changeSetId };
};

describe("a calculated date", () => {
  it("is added with its start and length, and keeps them once approved", async () => {
    // Given a Date column and a Duration column on People
    const { cookie } = await editor();
    const award = await dates.column(cookie);
    const after = await lengths.column(cookie);
    const calculation = {
      start: { column: award.id },
      add: { column: after.id },
    };

    // When a calculated date adds one to the other, and is approved
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, "calculated_date", calculation),
      201,
    );
    await test.approveLists();

    // Then it keeps its calculation, and has no list or unit
    const { fields } = await ok<{ fields: Field[] }>(
      await send(cookie, "GET", "/api/people"),
    );
    expect(fields.find(({ id }) => id === field.id)).toMatchObject({
      type: "calculated_date",
      calculation,
      listId: null,
      unit: null,
    });
  });

  it.each([
    ["a Duration column as its start", "Start needs to be a Date column."],
    ["a Date column as its length", "Add needs to be a Duration column."],
  ])("refuses %s", async (which, refusal) => {
    const { cookie } = await editor();
    const award = await dates.column(cookie);
    const after = await lengths.column(cookie);
    const [start, add] = which.startsWith("a Duration")
      ? [after, after]
      : [award, award];
    const refused = await calculated(cookie, "calculated_date", {
      start: { column: start.id },
      add: { column: add.id },
    });
    expect(refused.statusCode).toBe(400);
    expect(errorOf(refused)).toBe(refusal);
  });

  it("refuses a column on another table", async () => {
    const { cookie } = await editor();
    const planner = await test.signedIn("product-manager");
    const onFeatures = await dates.column(planner.cookie, {
      table: "features",
    });
    const refused = await calculated(cookie, "calculated_date", {
      start: { column: onFeatures.id },
      add: { length: { amount: 2, unit: "wk" } },
    });
    expect(errorOf(refused)).toBe("Start needs to be a Date column.");
  });

  it("refuses a fixed day plus a fixed length, which never changes", async () => {
    const { cookie } = await editor();
    const refused = await calculated(cookie, "calculated_date", {
      start: { day: "2027-05-31" },
      add: { length: { amount: 10, unit: "wd" } },
    });
    expect(refused.statusCode).toBe(400);
    expect(refused.json()).toEqual({ error: "Bad Request" });
  });

  it("is never given a value", async () => {
    const { cookie } = await editor();
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, "calculated_date", {
        start: { today: true },
        add: { length: { amount: 2, unit: "wk" } },
      }),
      201,
    );
    await test.approveLists();
    const id = await addedId(cookie);
    const given = await send(cookie, "PATCH", `/api/people/${id}`, {
      days: { [field.id]: "2027-01-11" },
    });
    expect(given.statusCode).toBe(400);
  });

  it("keeps the columns it uses until it no longer does", async () => {
    // Given a calculated date from a Date column
    const { cookie } = await editor();
    const award = await dates.column(cookie);
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, "calculated_date", {
        start: { column: award.id },
        add: { length: { amount: 2, unit: "wk" } },
      }),
      201,
    );

    // When the Date column is removed
    const removed = await send(
      cookie,
      "DELETE",
      `/api/people/columns/${award.id}`,
    );

    // Then it is refused, naming the column that uses it
    expect(removed.statusCode).toBe(409);
    expect(errorOf(removed)).toBe(
      `${named(field.name)} uses ${named(award.name)}, so change or remove ${named(field.name)} first.`,
    );
  });

  it("refuses an undo bringing back a removal of a column it has used since", async () => {
    // Given an approved Date column whose drafted removal was discarded
    const { cookie } = await editor();
    const award = await dates.column(cookie);
    await test.approveLists();
    await send(cookie, "DELETE", `/api/people/columns/${award.id}`);
    const { changeSetId } = await ok<{ changeSetId: string }>(
      await send(cookie, "DELETE", `/api/people/columns/${award.id}/draft`),
    );

    // And a calculated date drafted from it since
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, "calculated_date", {
        start: { column: award.id },
        add: { length: { amount: 2, unit: "wk" } },
      }),
      201,
    );

    // When the discard is undone, which would draft the removal again
    const undone = await send(cookie, "POST", `/api/undo/${changeSetId}`);

    // Then it is refused, naming the column that uses it
    expect(undone.statusCode).toBe(409);
    expect(errorOf(undone)).toBe(
      `${named(field.name)} uses ${named(award.name)}, so change or remove ${named(field.name)} first.`,
    );
  });

  it("refuses an undo bringing back a calculated date from a column drafted to be removed since", async () => {
    // Given a calculated date from an approved Date column, whose draft was discarded
    const { cookie, award, changeSetId } = await discardedCalculatedDate();

    // And the Date column drafted to be removed since
    await ok(await send(cookie, "DELETE", `/api/people/columns/${award.id}`));

    // When the discard is undone, which would draft the calculated date again
    const undone = await send(cookie, "POST", `/api/undo/${changeSetId}`);

    // Then it is refused, as changed since
    expect([undone.statusCode, errorOf(undone)]).toEqual([409, changedSince]);
  });

  it("refuses an undo bringing back a calculated date looser than its column has become", async () => {
    // Given a General calculated date from an approved Date column, whose draft was discarded
    const { cookie, award, field, changeSetId } =
      await discardedCalculatedDate();

    // And the Date column made Confidential since
    await ok(
      await send(cookie, "PUT", `/api/columns/${award.id}/class`, {
        dataClass: "confidential",
      }),
    );

    // When the discard is undone, which would draft the calculated date again
    const undone = await send(cookie, "POST", `/api/undo/${changeSetId}`);

    // Then it is refused, naming the class it needs
    expect([undone.statusCode, errorOf(undone)]).toEqual([
      400,
      `${named(award.name)} is Confidential, so ${named(field.name)} needs that class or a stricter one.`,
    ]);
  });
});

describe("a calculation changed", () => {
  it("is drafted, and recorded in the change history in words", async () => {
    // Given an approved calculated date from a Date column
    const { cookie } = await editor();
    const award = await dates.column(cookie);
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, "calculated_date", {
        start: { column: award.id },
        add: { length: { amount: 2, unit: "wk" } },
      }),
      201,
    );
    await test.approveLists();

    // When only its Add changes
    const { field: changed } = await ok<{ field: Field }>(
      await send(cookie, "PUT", `/api/people/columns/${field.id}`, {
        name: field.name,
        type: "calculated_date",
        visibility: "general",
        calculation: {
          start: { column: award.id },
          add: { length: { amount: 10, unit: "wd" } },
        },
      }),
    );
    await test.approveLists();

    // Then it's drafted, and once approved the live column holds it, and the history names the
    // start by its column's name
    expect(changed.calculation).toMatchObject({
      add: { length: { amount: 10, unit: "wd" } },
    });
    const { fields: read } = await ok<{ fields: Field[] }>(
      await send(cookie, "GET", "/api/people"),
    );
    const live = read.find(({ id }) => id === field.id);
    expect(live?.draft).toBeUndefined();
    expect(live?.calculation).toMatchObject({
      add: { length: { amount: 10, unit: "wd" } },
    });
    const history = await ok<{
      entries: {
        records: { fields: { field: string; newValue: unknown }[] }[];
      }[];
    }>(await send(cookie, "GET", "/api/changes"));
    const fields = history.entries.flatMap(({ records }) =>
      records.flatMap((record) => record.fields),
    );
    expect(fields).toContainEqual(
      expect.objectContaining({
        field: "calculation",
        newValue: `${award.name} + 10 wd`,
      }),
    );
  });
});

describe("the columns a calculated column uses", () => {
  const approver = () => test.signedIn("engineering-director");
  const decide = async (body: object) =>
    test.request(
      (await approver()).cookie,
      "POST",
      "/api/drafts/approval",
      body,
    );

  it("aren't discarded while only drafted and in use", async () => {
    const { cookie } = await editor();
    const { field: award } = await ok<{ field: Field }>(
      await send(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Award"),
        type: "date",
        visibility: "general",
      }),
      201,
    );
    await ok(
      await calculated(cookie, "calculated_date", {
        start: { column: award.id },
        add: { length: { amount: 1, unit: "wk" } },
      }),
      201,
    );
    const discarded = await send(
      cookie,
      "DELETE",
      `/api/people/columns/${award.id}/draft`,
    );
    expect(discarded.statusCode).toBe(409);
  });

  it("aren't discarded while someone else's calculated column uses them", async () => {
    // Given a column only drafted to be added, and a calculated date following it, published by
    // someone else
    const { cookie } = await editor();
    const { field: award } = await ok<{ field: Field }>(
      await send(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Award"),
        type: "date",
        visibility: "general",
      }),
      201,
    );
    const { field: kickOff } = await ok<{ field: Field }>(
      await calculated((await editor()).cookie, "calculated_date", {
        start: { column: award.id },
        add: { length: { amount: 1, unit: "wk" } },
      }),
      201,
    );

    // When its maker discards it
    const discarded = await send(
      cookie,
      "DELETE",
      `/api/people/columns/${award.id}/draft`,
    );

    // Then it is refused, naming the calculated date
    expect(discarded.statusCode, discarded.body).toBe(409);
    expect(errorOf(discarded)).toContain(kickOff.name);
  });

  it("are approved before, or with, the calculated column", async () => {
    const { cookie } = await editor();
    const { field: award } = await ok<{ field: Field }>(
      await send(cookie, "POST", "/api/people/columns", {
        name: unique("Fictional Award"),
        type: "date",
        visibility: "general",
      }),
      201,
    );
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, "calculated_date", {
        start: { column: award.id },
        add: { length: { amount: 1, unit: "wk" } },
      }),
      201,
    );
    const alone = await decide({ columns: [field.id] });
    expect(alone.statusCode).toBe(409);
    expect((await decide({ columns: [award.id, field.id] })).statusCode).toBe(
      200,
    );
  });

  it("aren't removed on approval while a live calculated column uses them", async () => {
    // Given a live calculated column, whose draft stops using its Date column
    const { cookie } = await editor();
    const award = await dates.column(cookie);
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, "calculated_date", {
        start: { column: award.id },
        add: { length: { amount: 1, unit: "wk" } },
      }),
      201,
    );
    await test.approveLists();
    await ok(
      await send(cookie, "PUT", `/api/people/columns/${field.id}`, {
        name: field.name,
        type: "calculated_date",
        visibility: "general",
        calculation: {
          start: { today: true },
          add: { length: { amount: 1, unit: "wk" } },
        },
      }),
    );

    // When removing the Date column is drafted
    const removed = await send(
      cookie,
      "DELETE",
      `/api/people/columns/${award.id}`,
    );

    // Then it's refused while the live calculated column still uses it
    expect(removed.statusCode).toBe(409);
  });

  it("are never of a stricter class than the calculated column, either way", async () => {
    const { cookie } = await editor();
    const award = await dates.column(cookie, { visibility: "confidential" });
    const looser = await calculated(cookie, "calculated_date", {
      start: { column: award.id },
      add: { length: { amount: 1, unit: "wk" } },
    });
    expect(errorOf(looser)).toContain(
      `${named(award.name)} is Confidential, so `,
    );
    expect(errorOf(looser)).toContain("needs that class or a stricter one");
    const general = await dates.column(cookie);
    const { field } = await ok<{ field: Field }>(
      await calculated(cookie, "calculated_date", {
        start: { column: general.id },
        add: { length: { amount: 1, unit: "wk" } },
      }),
      201,
    );
    await test.approveLists();
    const raised = await send(
      cookie,
      "PUT",
      `/api/columns/${general.id}/class`,
      { dataClass: "confidential" },
    );
    expect(errorOf(raised)).toBe(
      `${named(field.name)} uses ${named(general.name)}, so give ${named(field.name)} that class first.`,
    );
  });
});

describe("a drafted column's class", () => {
  it("moves with its unit or calculation kept", async () => {
    const { cookie } = await editor();
    const after = await send(cookie, "POST", "/api/people/columns", {
      name: unique("Fictional After"),
      type: "duration",
      visibility: "general",
      unit: "wd",
    });
    const kickOff = await calculated(cookie, "calculated_date", {
      start: { today: true },
      add: { length: { amount: 1, unit: "wk" } },
    });
    for (const added of [after, kickOff]) {
      const { field } = added.json<{ field: Field }>();
      await ok(
        await send(cookie, "PUT", `/api/columns/${field.id}/class`, {
          dataClass: "personal",
        }),
      );
    }
    const { fields } = await ok<{ fields: Field[] }>(
      await send(cookie, "GET", "/api/people"),
    );
    const read = (added: typeof after) =>
      fields.find(({ id }) => id === added.json<{ field: Field }>().field.id);
    expect(read(after)).toMatchObject({ visibility: "personal", unit: "wd" });
    expect(read(kickOff)).toMatchObject({
      visibility: "personal",
      calculation: { start: { today: true } },
    });
  });
});

describe("a calculated duration", () => {
  it("runs from today to a fixed day, and refuses today to today", async () => {
    const { cookie } = await editor();
    await ok(
      await calculated(cookie, "calculated_duration", {
        start: { today: true },
        end: { day: "2027-12-31" },
      }),
      201,
    );
    const refused = await calculated(cookie, "calculated_duration", {
      start: { today: true },
      end: { today: true },
    });
    expect([refused.statusCode, refused.json()]).toEqual([
      400,
      { error: "Bad Request" },
    ]);
  });

  it("refuses a Duration column as its end", async () => {
    const { cookie } = await editor();
    const after = await lengths.column(cookie);
    const refused = await calculated(cookie, "calculated_duration", {
      start: { today: true },
      end: { column: after.id },
    });
    expect(errorOf(refused)).toBe("End needs to be a Date column.");
  });
});

describe("the working days", () => {
  it("are sent with the session to every reader", async () => {
    const { cookie } = await test.signedIn("team-member");
    const session = (await test.request(cookie, "GET", "/api/session")).json<{
      settings: { workingDays: number[] };
    }>();
    expect(session.settings.workingDays).toEqual([0, 1, 2, 3, 4]);
  });
});
