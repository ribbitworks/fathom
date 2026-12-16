// SPDX-License-Identifier: Apache-2.0

// Integration tests for undoing changes to People's columns and their drafts, against a PostgreSQL
// server of their own, including changes saved before columns had drafts.

import { fields, lists } from "@fathom/db";
import { defaultClasses, type List, type Permission } from "@fathom/shared";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
  onTestFinished,
} from "vitest";
import { recordChanges } from "./data/changes.ts";
import { createDataAccess } from "./data/index.ts";
import { ForbiddenError, NotFoundError } from "./errors.ts";
import { testPosition, unique } from "./test-app.ts";
import {
  test,
  approver,
  editor,
  editorActor,
  send,
  decide,
  readPeople,
  liveList,
  draftColumn,
  liveColumn,
  livePerson,
  liveField,
  changeSet,
  startColumnDraftTests,
  closeColumnDraftTests,
} from "./test-column-drafts.ts";

beforeAll(startColumnDraftTests);

afterAll(closeColumnDraftTests);

describe("undoing edits to drafts of columns", () => {
  it("puts back a column's draft and a removal, and takes out a draft adding it", async () => {
    const { list } = await liveList(["A"]);
    const field = await liveColumn(list.id);
    const renamed = await send("PUT", `/api/people/columns/${field.id}`, {
      name: unique("Fictional Renamed"),
      listId: list.id,
    });
    expect(
      (await send("POST", `/api/undo/${changeSet(renamed)}`)).statusCode,
    ).toBe(200);
    expect(
      (await readPeople()).fields.find(({ id }) => id === field.id),
    ).not.toHaveProperty("draft");

    const removed = await send("DELETE", `/api/people/columns/${field.id}`);
    await send("POST", `/api/undo/${changeSet(removed)}`);
    expect(
      (await readPeople()).fields.find(({ id }) => id === field.id),
    ).not.toHaveProperty("draft");

    const { field: added, changeSetId } = await draftColumn(list.id);
    await send("POST", `/api/undo/${changeSetId}`);
    expect(
      (await readPeople()).fields.find(({ id }) => id === added.id),
    ).toBeUndefined();

    const discarded = await draftColumn(list.id);
    const thrown = await send(
      "DELETE",
      `/api/people/columns/${discarded.field.id}`,
    );
    await draftColumn(list.id, { name: discarded.field.name });
    expect(
      (await send("POST", `/api/undo/${changeSet(thrown)}`)).statusCode,
    ).toBe(409);
  });
});

describe("undoing a column draft's discard", () => {
  it("puts the draft back for everyone at once, leaving its maker nothing to submit", async () => {
    // Given a live column's rename, waiting, which its maker discards
    const { list } = await liveList(["A"]);
    const field = await liveColumn(list.id);
    const name = unique("Fictional Renamed");
    await send("PUT", `/api/people/columns/${field.id}`, {
      name,
      listId: list.id,
    });
    const discarded = await send(
      "DELETE",
      `/api/people/columns/${field.id}/draft`,
    );

    // When its maker undoes the discard, submitting nothing
    const undone = await test.request(
      editor.cookie,
      "POST",
      `/api/undo/${changeSet(discarded)}`,
      undefined,
      { publish: false },
    );

    // Then the approver reads the rename waiting again, and the maker has nothing to submit
    expect(undone.statusCode, undone.body).toBe(200);
    expect(
      (await readPeople(approver.cookie)).fields.find(
        ({ id }) => id === field.id,
      ),
    ).toMatchObject({ name, draft: { state: "waiting" } });
    const left = await test.request(editor.cookie, "GET", "/api/unpublished");
    expect(left.json<{ changes: unknown[] }>().changes).toEqual([]);
  });
});

describe("undoing changes to columns saved before columns had drafts", () => {
  it("puts back the list a column drew on only while that list is live and not retired", async () => {
    const { list: first } = await liveList(["A"]);
    const { list: second } = await liveList(["B"]);
    const field = await liveColumn(first.id);
    await test.connection
      .update(fields)
      .set({ listId: second.id })
      .where(eq(fields.id, field.id));
    const changed = await test.connection.transaction((transaction) =>
      recordChanges(transaction, editorActor(), [
        {
          recordType: "field",
          recordId: field.id,
          action: "changed",
          field: "listId",
          tier: "general",
          oldValue: first.id,
          newValue: second.id,
        },
      ]),
    );
    const setRetired = (retired: boolean) =>
      test.connection
        .update(lists)
        .set({ retired })
        .where(eq(lists.id, first.id));
    await setRetired(true);
    expect(
      (await send("POST", `/api/undo/${String(changed)}`)).statusCode,
    ).toBe(400);
    expect((await liveField(field.id))?.listId).toBe(second.id);
    await setRetired(false);
    expect(
      (await send("POST", `/api/undo/${String(changed)}`)).statusCode,
    ).toBe(200);
    expect((await liveField(field.id))?.listId).toBe(first.id);
    const gone = await test.connection.transaction((transaction) =>
      recordChanges(transaction, editorActor(), [
        {
          recordType: "field",
          recordId: field.id,
          action: "changed",
          field: "listId",
          tier: "general",
          oldValue: randomUUID(),
          newValue: first.id,
        },
      ]),
    );
    expect((await send("POST", `/api/undo/${String(gone)}`)).statusCode).toBe(
      400,
    );
  });

  it("puts back a column's settings, and takes out a column added, unless values or drafts hold it", async () => {
    const { list, choices } = await liveList(["A"]);
    const field = await liveColumn(list.id);
    const other = await liveColumn(list.id);
    const renamed = unique("Fictional Renamed");
    const otherRenamed = unique("Fictional Other Renamed");
    await test.connection
      .update(fields)
      .set({ name: renamed })
      .where(eq(fields.id, field.id));
    await test.connection
      .update(fields)
      .set({ name: otherRenamed })
      .where(eq(fields.id, other.id));
    const changed = await test.connection.transaction((transaction) =>
      recordChanges(transaction, editorActor(), [
        {
          recordType: "field",
          recordId: field.id,
          action: "changed",
          field: "name",
          tier: "general",
          oldValue: field.name,
          newValue: renamed,
        },
        {
          recordType: "field",
          recordId: other.id,
          action: "changed",
          field: "name",
          tier: "general",
          oldValue: other.name,
          newValue: otherRenamed,
        },
      ]),
    );
    expect(
      (await send("POST", `/api/undo/${String(changed)}`)).statusCode,
    ).toBe(200);
    expect((await liveField(field.id))?.name).toBe(field.name);
    expect((await liveField(other.id))?.name).toBe(other.name);

    const addLegacy = async () => {
      const id = randomUUID();
      const row = {
        id,
        tableName: "people",
        name: unique("Fictional Legacy"),
        listId: list.id,
        multiple: false,
        required: false,
      };
      await test.connection.insert(fields).values(row);
      const changeSetId = await test.connection.transaction((transaction) =>
        recordChanges(
          transaction,
          editorActor(),
          (
            ["tableName", "name", "listId", "multiple", "required"] as const
          ).map((name) => ({
            recordType: "field" as const,
            recordId: id,
            action: "created" as const,
            field: name,
            tier: "general" as const,
            oldValue: null,
            newValue: new Map(Object.entries(row)).get(name),
          })),
        ),
      );
      return { id, changeSetId: String(changeSetId) };
    };
    const plain = await addLegacy();
    expect(
      (await send("POST", `/api/undo/${plain.changeSetId}`)).statusCode,
    ).toBe(200);
    expect(await liveField(plain.id)).toBeUndefined();

    const valued = await addLegacy();
    await livePerson({ [valued.id]: [String(choices[0]?.id)] });
    expect(
      (await send("POST", `/api/undo/${valued.changeSetId}`)).statusCode,
    ).toBe(409);

    const drafted = await addLegacy();
    await send("POST", "/api/people", {
      people: [
        {
          preferredName: unique("Fictional Person"),
          employeeId: unique("E"),
          positionId: testPosition,
          values: { [drafted.id]: [String(choices[0]?.id)] },
        },
      ],
    });
    expect(
      (await send("POST", `/api/undo/${drafted.changeSetId}`)).statusCode,
    ).toBe(409);
  });
});

describe("undoing changes to column drafts", () => {
  it("takes out a column its maker added and hasn't published", async () => {
    const { list } = await liveList(["A"]);
    const added = await test.request(
      editor.cookie,
      "POST",
      "/api/people/columns",
      { name: unique("Fictional Column"), listId: list.id },
      { publish: false },
    );
    const { field, changeSetId } = added.json<{
      field: { id: string };
      changeSetId: string;
    }>();

    const undone = await test.request(
      editor.cookie,
      "POST",
      `/api/undo/${changeSetId}`,
    );

    expect(undone.statusCode, undone.body).toBe(200);
    expect((await readPeople()).fields.map(({ id }) => id)).not.toContain(
      field.id,
    );
  });

  // Drafts a column, discards it, changes something with the given step, and tries to undo the
  // discard, which would put the draft back.
  async function undoDiscardAfter(
    step: (list: List, name: string) => Promise<unknown>,
  ) {
    const { list } = await liveList(["A"]);
    const { field } = await draftColumn(list.id);
    const { changeSetId } = (
      await send("DELETE", `/api/people/columns/${field.id}/draft`)
    ).json<{ changeSetId: string }>();
    await step(list, field.name);
    return (await send("POST", `/api/undo/${changeSetId}`)).statusCode;
  }

  it("refuses a name taken since, and a list retired or deleted since", async () => {
    expect(
      await undoDiscardAfter((list, name) =>
        send("POST", "/api/people/columns", { name, listId: list.id }),
      ),
    ).toBe(409);
    expect(
      await undoDiscardAfter(async (list) => {
        await send("PUT", `/api/lists/${list.id}/retired`, { retired: true });
        return decide("approval", { lists: [list.id] });
      }),
    ).toBe(409);
    expect(
      await undoDiscardAfter(async (list) => {
        await send("DELETE", `/api/lists/${list.id}`);
        return decide("approval", { lists: [list.id] });
      }),
    ).toBe(409);
  });

  // A column on a Personal list whose removal its remover drafted and then discarded.
  async function discardedRemoval() {
    const remover = await test.signedIn("workforce-administrator");
    const { list } = await liveList(["A"], "personal");
    const column = await liveColumn(list.id);
    await test.request(
      remover.cookie,
      "DELETE",
      `/api/people/columns/${column.id}`,
    );
    const { changeSetId } = (
      await test.request(
        remover.cookie,
        "DELETE",
        `/api/people/columns/${column.id}/draft`,
      )
    ).json<{ changeSetId: string }>();
    return { remover, list, changeSetId };
  }

  it("refuses to put back a removal once its maker may no longer see the column's values", async () => {
    const { remover, changeSetId } = await discardedRemoval();
    // No role changes people without seeing Personal details today, so the actor is made by hand.
    const generalPeopleOnly = {
      user: { id: remover.id, name: "Fictional Remover", email: "" },
      roleId: null,
      dataClasses: defaultClasses,
      permissions: ["people:edit", "people:view"] as Permission[],
    };
    await expect(
      createDataAccess(test.connection).undo(generalPeopleOnly, changeSetId),
    ).rejects.toThrow(ForbiddenError);
  });

  it("answers putting back a removal of a column whose list has since moved past its maker's class as for a column that isn't there", async () => {
    // Given a column on a Personal list, its removal drafted and discarded, and the list since moved
    // to Confidential
    const { remover, list, changeSetId } = await discardedRemoval();
    const moved = await test.request(
      remover.cookie,
      "PUT",
      `/api/lists/${list.id}/class`,
      { dataClass: "confidential" },
    );
    expect(moved.statusCode, moved.body).toBe(200);
    const withoutConfidential = {
      user: { id: remover.id, name: "Fictional Remover", email: "" },
      roleId: null,
      dataClasses: defaultClasses,
      permissions: [
        "configuration:edit",
        "configuration:view",
        "people:edit",
        "people:view",
        "personal:view",
      ] as Permission[],
    };

    // When its maker, who sees Personal details but not Confidential ones, undoes the discard,
    // Then there is no such column for them
    await expect(
      createDataAccess(test.connection).undo(withoutConfidential, changeSetId),
    ).rejects.toThrow(NotFoundError);
  });

  it("puts back a column drafted to be added once its discarding is undone", async () => {
    expect(await undoDiscardAfter(() => Promise.resolve())).toBe(200);
  });

  it("puts back a removal once its discarding is undone", async () => {
    const { list } = await liveList(["A"]);
    const column = await liveColumn(list.id);
    await send("DELETE", `/api/people/columns/${column.id}`);
    const { changeSetId } = (
      await send("DELETE", `/api/people/columns/${column.id}/draft`)
    ).json<{ changeSetId: string }>();
    expect((await send("POST", `/api/undo/${changeSetId}`)).statusCode).toBe(
      200,
    );
    expect(
      (await readPeople()).fields.find(({ id }) => id === column.id)?.draft,
    ).toMatchObject({ action: "deleted" });
  });

  it("puts back a change to a live column's draft", async () => {
    const { list } = await liveList(["A"]);
    const column = await liveColumn(list.id);
    const { changeSetId } = (
      await send("PUT", `/api/people/columns/${column.id}`, {
        name: unique("Fictional Renamed"),
        listId: list.id,
      })
    ).json<{ changeSetId: string }>();
    expect((await send("POST", `/api/undo/${changeSetId}`)).statusCode).toBe(
      200,
    );
    expect(
      (await readPeople()).fields.find(({ id }) => id === column.id),
    ).not.toHaveProperty("draft");
  });
});

describe("undoing a column's draft as drafting would", () => {
  it("refuses taking out a column drafted to be added while a calculated column works out from it", async () => {
    // Given a Date column drafted to be added, and a calculated date drafted to work out from it
    const added = await send("POST", "/api/people/columns", {
      name: unique("Fictional Raised"),
      type: "date",
      visibility: "general",
    });
    expect(added.statusCode, added.body).toBe(201);
    const date = added.json<{ field: { id: string } }>().field;
    const followerName = unique("Fictional Chase By");
    const follower = await send("POST", "/api/people/columns", {
      name: followerName,
      type: "calculated_date",
      visibility: "general",
      calculation: {
        start: { column: date.id },
        add: { length: { amount: 2, unit: "wk" } },
      },
    });
    expect(follower.statusCode, follower.body).toBe(201);
    // Leave neither draft for later tests to meet, whatever the undo did
    onTestFinished(async () => {
      const followerId = follower.json<{ field: { id: string } }>().field.id;
      for (const id of [followerId, date.id]) {
        await send("DELETE", `/api/people/columns/${id}/draft`);
      }
    });

    // When the change that added the Date column is undone
    const undone = await send("POST", `/api/undo/${changeSet(added)}`);

    // Then it is refused, as discarding it is, naming the column that follows it, and the Date
    // column's draft stays
    expect(undone.statusCode, undone.body).toBe(409);
    expect(undone.json<{ error: string }>().error).toContain(followerName);
    expect(
      (await readPeople()).fields.find(({ id }) => id === date.id),
    ).toBeDefined();
  });

  it("answers undoing a change to a column whose list has since moved past the role's class as for a column that isn't there", async () => {
    // Given a renamer, who sees Personal details but not Confidential ones, and their rename of a
    // column on a General list, which then moves to Confidential
    const renamer = await test.signedIn([
      "configuration:edit",
      "configuration:view",
      "people:edit",
      "people:view",
      "personal:view",
    ]);
    const { list } = await liveList(["A"]);
    const column = await liveColumn(list.id);
    const name = unique("Fictional Renamed");
    const renamed = await test.request(
      renamer.cookie,
      "PUT",
      `/api/people/columns/${column.id}`,
      { name, listId: list.id },
    );
    expect(renamed.statusCode, renamed.body).toBe(200);
    const moved = await test.request(
      approver.cookie,
      "PUT",
      `/api/lists/${list.id}/class`,
      { dataClass: "confidential" },
    );
    expect(moved.statusCode, moved.body).toBe(200);

    // When the renamer undoes the rename
    const undone = await test.request(
      renamer.cookie,
      "POST",
      `/api/undo/${changeSet(renamed)}`,
    );

    // Then there is no such column, and its draft is as it was
    expect(undone.statusCode, undone.body).toBe(404);
    expect(undone.json<{ error: string }>().error).toBe(
      "There is no such column.",
    );
    expect(
      (await readPeople(approver.cookie)).fields.find(
        ({ id }) => id === column.id,
      )?.name,
    ).toBe(name);
  });
});
