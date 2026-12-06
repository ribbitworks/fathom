// SPDX-License-Identifier: Apache-2.0

// Tests for naming the records keys name, against a migrated PostgreSQL server: what each starting
// role is told of every kind, that a record not shown, one removed and a key naming nothing are
// answered alike, and private pages' keys for their maker alone.

import {
  accessHistory,
  cyclePatterns,
  plannedHires,
  recordKeys,
} from "@fathom/db";
import {
  mostNamedKeys,
  type NamedKey,
  type PrivatePage,
  permissionSchema,
  type RecordKeyKind,
  type Role,
  roleSchema,
  startingRoles,
  withImplied,
} from "@fathom/shared";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { errorOf, startTestApp, type TestApp } from "./test-app.ts";
import { type KindCase, recordOfEveryKind } from "./test-record-kinds.ts";

let test: TestApp;
let everything: string;

beforeAll(async () => {
  test = await startTestApp();
  everything = (await test.signedIn(permissionSchema.options)).cookie;
});

afterAll(async () => {
  await test.close();
});

async function keyOf(kind: RecordKeyKind, id: string): Promise<string> {
  const [row] = await test.connection
    .select({ keyNumber: recordKeys.keyNumber })
    .from(recordKeys)
    .where(and(eq(recordKeys.kind, kind), eq(recordKeys.recordId, id)));
  if (row === undefined) throw new Error(`${kind} ${id} has no key`);
  return `${kind.toUpperCase()}-${String(row.keyNumber)}`;
}

const ask = (cookie: string, keys: readonly string[]) =>
  test.request(cookie, "POST", "/api/records/named", { keys });

async function named(
  cookie: string,
  keys: readonly string[],
): Promise<NamedKey[]> {
  const response = await ask(cookie, keys);
  expect(response.statusCode, response.body).toBe(200);
  return response.json<{ records: NamedKey[] }>().records;
}

// The answer with its key taken out, which is all that may tell records apart.
const withoutKey = ({ kind, name }: NamedKey) => ({ kind, name });

// A number no record of any kind holds in these tests.
const unknownNumber = 2_000_000_000;

describe("naming every kind of record for each starting role", () => {
  let cases: KindCase[];
  let removed: { kind: RecordKeyKind; key: string }[];
  const readers = new Map<Role, string>();

  beforeAll(async () => {
    cases = await recordOfEveryKind(test.connection);
    const gone = await recordOfEveryKind(test.connection);
    removed = await Promise.all(
      gone.map(async ({ kind, id }) => ({ kind, key: await keyOf(kind, id) })),
    );
    const stream = gone.find((each) => each.kind === "schedule");
    await test.connection
      .delete(cyclePatterns)
      .where(eq(cyclePatterns.streamId, String(stream?.id)));
    for (const { table, id } of gone) {
      await test.connection.delete(table).where(eq(table.id, id));
    }
    for (const role of roleSchema.options) {
      readers.set(role, (await test.signedIn(role)).cookie);
    }
  });

  it.each(roleSchema.options)(
    "names a record a %s is shown, and answers every other by its kind alone",
    async (role) => {
      // The role is always one of the starting roles.
      // eslint-disable-next-line security/detect-object-injection
      const granted = withImplied(startingRoles[role].permissions);
      const live = await Promise.all(
        cases.map(async (each) => ({
          ...each,
          key: await keyOf(each.kind, each.id),
        })),
      );
      const unknown = [...new Set(live.map(({ kind }) => kind))].map(
        (kind) => ({
          kind,
          key: `${kind.toUpperCase()}-${String(unknownNumber)}`,
        }),
      );
      const asked = [...live, ...removed, ...unknown];
      const answers = await named(
        readers.get(role) ?? "",
        asked.map(({ key }) => key),
      );
      expect(answers).toEqual([
        ...live.map(({ kind, key, name, seenBy }) =>
          seenBy(granted) ? { key, kind, name } : { key, kind },
        ),
        ...removed.map(({ kind, key }) => ({ key, kind })),
        ...unknown.map(({ kind, key }) => ({ key, kind })),
      ]);
    },
  );

  it("answers a record not shown, one removed and a key naming nothing alike", async () => {
    const viewer = (await test.signedIn([])).cookie;
    const feature = cases.find(({ kind }) => kind === "feature");
    const keys = [
      await keyOf("feature", String(feature?.id)),
      String(removed.find(({ kind }) => kind === "feature")?.key),
      `FEATURE-${String(unknownNumber)}`,
    ];
    const answers = (await named(viewer, keys)).map(withoutKey);
    expect(answers).toEqual([
      { kind: "feature" },
      { kind: "feature" },
      { kind: "feature" },
    ]);
  });

  it("names a filled hire as the person who filled it", async () => {
    const hire = cases.find(({ kind }) => kind === "hire");
    const person = cases.find(({ kind }) => kind === "person");
    await test.connection
      .update(plannedHires)
      .set({ filledBy: String(person?.id) })
      .where(eq(plannedHires.id, String(hire?.id)));
    try {
      const key = await keyOf("hire", String(hire?.id));
      expect(await named(everything, [key])).toEqual([
        { key, kind: "hire", name: person?.name },
      ]);
    } finally {
      await test.connection
        .update(plannedHires)
        .set({ filledBy: null })
        .where(eq(plannedHires.id, String(hire?.id)));
    }
  });

  it("records nothing in the access history", async () => {
    const before = await test.connection.$count(accessHistory);
    const keys = await Promise.all(
      cases.map(({ kind, id }) => keyOf(kind, id)),
    );
    await named(everything, keys);
    expect(await test.connection.$count(accessHistory)).toBe(before);
  });
});

describe("naming a private page and its rows", () => {
  type SavedPage = { page: PrivatePage };

  it("names them to their maker alone", async () => {
    // Given a page with a row, made by a Feature Lead
    const maker = await test.signedIn("feature-lead");
    const made = await test.request(
      maker.cookie,
      "POST",
      "/api/private-pages",
      {
        name: "Fictional reading list",
        columns: [{ name: "Title", type: "text", visibility: "general" }],
      },
    );
    expect(made.statusCode, made.body).toBe(201);
    const { page } = made.json<SavedPage>();
    const withRow = await test.request(
      maker.cookie,
      "POST",
      `/api/private-pages/${page.id}/rows`,
      { texts: { [String(page.firstFieldId)]: "Fictional title" } },
    );
    expect(withRow.statusCode, withRow.body).toBe(201);
    const row = withRow.json<SavedPage>().page.rows[0];
    const keys = [`PAGE-${String(page.key)}`, `ROW-${String(row?.key)}`];

    // When the maker and another account that holds every permission ask
    const forMaker = await named(maker.cookie, keys);
    const forOther = await named(everything, keys);

    // Then only the maker is told their names
    expect(forMaker).toEqual([
      { key: keys[0], kind: "page", name: "Fictional reading list" },
      { key: keys[1], kind: "row", name: "Fictional title" },
    ]);
    expect(forOther).toEqual([
      { key: keys[0], kind: "page" },
      { key: keys[1], kind: "row" },
    ]);
  });

  it("answers a code naming nothing by its kind alone", async () => {
    expect(await named(everything, ["PAGE-2222", "ROW-22222"])).toEqual([
      { key: "PAGE-2222", kind: "page" },
      { key: "ROW-22222", kind: "row" },
    ]);
  });
});

describe("what may be asked", () => {
  it(`answers ${String(mostNamedKeys)} keys, each once, and refuses more`, async () => {
    const keys = Array.from(
      { length: mostNamedKeys },
      (_, index) => `FEATURE-${String(unknownNumber + index)}`,
    );
    expect(await named(everything, keys)).toHaveLength(mostNamedKeys);
    const unknown = `FEATURE-${String(unknownNumber)}`;
    expect(
      await named(everything, [`#${unknown}`, unknown.toLowerCase()]),
    ).toEqual([{ key: unknown, kind: "feature" }]);
    const tooMany = await ask(everything, [...keys, "FEATURE-1"]);
    expect(tooMany.statusCode).toBe(400);
    expect(errorOf(tooMany)).toContain(
      `Ask for at most ${String(mostNamedKeys)} keys at once`,
    );
  });

  it("refuses words that aren't a key", async () => {
    const response = await ask(everything, ["FEATURE-1", "not a key"]);
    expect(response.statusCode).toBe(400);
    expect(errorOf(response)).toContain("Not a key");
  });
});
