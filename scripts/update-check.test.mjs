// SPDX-License-Identifier: Apache-2.0

// Tests of what the update test finds wrong in a database after an update.

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  comparableSchema,
  parseTables,
  updateProblems,
} from "./update-check.mjs";

const schema = "CREATE TABLE fathom.people (id text);";

function database(tables, dumped = schema) {
  return { schema: dumped, tables: new Map(Object.entries(tables)) };
}

const people = { rows: 3, digest: "a1" };
const teams = { rows: 2, digest: "b2" };

describe("parseTables", () => {
  it("reads each table's rows and digest, skipping blank lines", () => {
    assert.deepEqual(
      parseTables("fathom.people|3|a1\n\nfathom.teams|0|\n"),
      new Map([
        ["fathom.people", { rows: 3, digest: "a1" }],
        ["fathom.teams", { rows: 0, digest: "" }],
      ]),
    );
  });
});

describe("comparableSchema", () => {
  it("leaves out comments, blank lines and the random restrict lines", () => {
    const dump = [
      "--",
      "-- Dumped from database version 19.0",
      "\\restrict abc123",
      "",
      "CREATE TABLE fathom.people (id text);",
      "\\unrestrict abc123",
    ].join("\n");
    assert.equal(
      comparableSchema(dump),
      "CREATE TABLE fathom.people (id text);",
    );
  });
});

describe("updateProblems", () => {
  it("finds nothing when every table is as it was", () => {
    const before = database({ "fathom.people": people });
    assert.deepEqual(
      updateProblems(before, database({ "fathom.people": people }), {
        patch: true,
      }),
      [],
    );
  });

  it("names a table that lost rows", () => {
    assert.deepEqual(
      updateProblems(
        database({ "fathom.people": people }),
        database({ "fathom.people": { rows: 1, digest: "c3" } }),
        { patch: false },
      ),
      ["fathom.people lost 2 of its 3 rows"],
    );
  });

  it("names a table that is gone", () => {
    assert.deepEqual(
      updateProblems(
        database({ "fathom.people": people, "fathom.teams": teams }),
        database({ "fathom.people": people }),
        { patch: false },
      ),
      ["fathom.teams is gone"],
    );
  });

  it("allows a release that isn't a patch to change rows, add rows and tables, and the schema", () => {
    assert.deepEqual(
      updateProblems(
        database({ "fathom.people": people }),
        database(
          {
            "fathom.people": { rows: 4, digest: "d4" },
            "fathom.teams": teams,
          },
          "CREATE TABLE fathom.people (id text, name text);",
        ),
        { patch: false },
      ),
      [],
    );
  });

  it("names, in a patch, a schema that changed, at its first changed line", () => {
    assert.deepEqual(
      updateProblems(
        database({}, "CREATE SCHEMA fathom;\nCREATE TABLE a (id text);"),
        database({}, "CREATE SCHEMA fathom;\nCREATE TABLE b (id text);"),
        { patch: true },
      ),
      [
        'The schema changed: line 2 was "CREATE TABLE a (id text);", now "CREATE TABLE b (id text);"',
      ],
    );
  });

  it("names, in a patch, a schema that only grew", () => {
    assert.deepEqual(
      updateProblems(
        database({}, "CREATE SCHEMA fathom;"),
        database({}, "CREATE SCHEMA fathom;\nCREATE TABLE b (id text);"),
        { patch: true },
      ),
      ['The schema changed: line 2 was "", now "CREATE TABLE b (id text);"'],
    );
  });

  it("names, in a patch, a table added and a table whose rows changed", () => {
    assert.deepEqual(
      updateProblems(
        database({ "fathom.people": people }),
        database({
          "fathom.people": { rows: 3, digest: "e5" },
          "fathom.teams": teams,
        }),
        { patch: true },
      ),
      ["fathom.people's rows changed", "fathom.teams was added"],
    );
  });
});
