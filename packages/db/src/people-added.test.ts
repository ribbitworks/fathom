// SPDX-License-Identifier: Apache-2.0

// Tests of adding people with their first dated values, and reading each as it is on a day, against a
// real PostgreSQL server.

import { startTestDatabase, type TestDatabase } from "@fathom/test-utils";
import { eq, inArray } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createDatabase, createPool, type Database } from "./client.ts";
import { datedRows, managerMarkOn, positionOn } from "./dated-values.ts";
import { insertPeople } from "./people-added.ts";
import { datedValues, listItems, lists, people } from "./schema.ts";

let database: TestDatabase;
let pool: ReturnType<typeof createPool>;
let connection: Database;

beforeAll(async () => {
  database = await startTestDatabase();
  pool = createPool(database.app, () => undefined);
  connection = createDatabase(pool);
});

afterAll(async () => {
  await pool.end();
  await database.remove();
});

describe("insertPeople", () => {
  it("adds each person with a position and manager mark from the start, giving their ids in order", async () => {
    const [position] = await connection
      .select({ id: listItems.id })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(eq(lists.builtIn, "positions"))
      .limit(1);
    const positionId = String(position?.id);
    const ids = await insertPeople(connection, [
      { preferredName: "Fictional First", employeeId: "IP-1", positionId },
      {
        preferredName: "Fictional Second",
        employeeId: "IP-2",
        positionId,
        isManager: true,
      },
    ]);
    const kept = await connection
      .select({
        personId: datedValues.personId,
        builtIn: datedValues.builtIn,
        fromDate: datedValues.fromDate,
        choiceId: datedValues.choiceId,
        flag: datedValues.flag,
      })
      .from(datedValues)
      .where(inArray(datedValues.personId, ids));
    expect(ids).toHaveLength(2);
    expect(kept).toEqual(
      expect.arrayContaining([
        {
          personId: ids[0],
          builtIn: "positionId",
          fromDate: null,
          choiceId: positionId,
          flag: null,
        },
        {
          personId: ids[0],
          builtIn: "isManager",
          fromDate: null,
          choiceId: null,
          flag: false,
        },
        {
          personId: ids[1],
          builtIn: "isManager",
          fromDate: null,
          choiceId: null,
          flag: true,
        },
      ]),
    );
    expect(kept).toHaveLength(4);
  });

  it("gives each detail as it is on a day: the latest kept by then, or the first", async () => {
    const [position, other] = await connection
      .select({ id: listItems.id })
      .from(listItems)
      .innerJoin(lists, eq(lists.id, listItems.listId))
      .where(eq(lists.builtIn, "positions"))
      .limit(2);
    const [id] = await insertPeople(connection, [
      {
        preferredName: "Fictional Promoted",
        employeeId: "IP-3",
        positionId: String(position?.id),
      },
    ]);
    await connection.insert(datedValues).values(
      datedRows(
        {
          personId: String(id),
          positionId: String(other?.id),
          isManager: true,
        },
        "2027-03-01",
      ),
    );
    const on = async (day: string) => {
      const [row] = await connection
        .select({
          positionId: positionOn(people.id, day),
          isManager: managerMarkOn(people.id, day),
        })
        .from(people)
        .where(eq(people.id, String(id)));
      return row;
    };
    expect(await on("2027-02-28")).toEqual({
      positionId: position?.id,
      isManager: false,
    });
    expect(await on("2027-03-01")).toEqual({
      positionId: other?.id,
      isManager: true,
    });
  });

  it("keeps only the details given from a day", () => {
    expect(
      datedRows({ personId: "p", isManager: false }, "2027-03-01"),
    ).toEqual([
      {
        personId: "p",
        builtIn: "isManager",
        fromDate: "2027-03-01",
        flag: false,
      },
    ]);
    expect(datedRows({ personId: "p", positionId: "c" }, null)).toEqual([
      { personId: "p", builtIn: "positionId", fromDate: null, choiceId: "c" },
    ]);
  });

  it("adds nobody when given nobody", async () => {
    expect(await insertPeople(connection, [])).toEqual([]);
  });
});
