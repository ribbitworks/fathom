// SPDX-License-Identifier: Apache-2.0

// Tests for how the change history names each kind of record, and puts a record added or removed
// with its parts in one line.

import { type ChangedRecord, changedRecordKinds } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { describeEntry, describeRecord } from "./changes.ts";

describe("every kind of record in the change history", () => {
  const saved = (
    kind: string,
    action: string,
    name: string | null,
  ): ChangedRecord => ({
    kind,
    action,
    name,
    list: "Fictional Parent",
    draft: false,
    fields: [{ field: "name", oldValue: "Fictional Old", newValue: name }],
  });

  it.each(changedRecordKinds)("names the kind %s", (kind) => {
    for (const action of ["created", "changed", "deleted"]) {
      expect(
        describeRecord(saved(kind, action, "Fictional Thing")).sentence,
      ).not.toMatch(/\ba record\b/);
    }
  });

  it.each(changedRecordKinds)(
    "counts records of the kind %s added together",
    (kind) => {
      const lines = describeEntry({
        id: "00000000-0000-4000-8000-000000000001",
        kind: "edit",
        madeAt: "2026-10-30T15:00:00.000Z",
        madeBy: "Fictional Person",
        records: [
          saved(kind, "created", "Fictional One"),
          saved(kind, "created", "Fictional Two"),
        ],
      });
      for (const { sentence } of lines) {
        expect(sentence).not.toMatch(/\brecords?\b/);
      }
    },
  );

  it("names a kind it does not know generally", () => {
    expect(describeRecord(saved("unknown", "created", null)).sentence).toBe(
      "added a record",
    );
  });
});

describe("a record added or removed with its parts in the change history", () => {
  it.each([
    [
      "a page",
      { kind: "private-page", name: "Fictional Reading", list: null },
      "added the private page Fictional Reading",
    ],
    [
      "a column on its page",
      { kind: "private-column", name: "Name", list: "Fictional Reading" },
      "added the column Name on Fictional Reading",
    ],
    [
      "a row on its page",
      { kind: "private-row", name: null, list: "Fictional Reading" },
      "added a row on Fictional Reading",
    ],
    [
      "a row whose page is not named",
      { kind: "private-row", name: null, list: null },
      "added a row",
    ],
  ])("names %s", (_case, named, sentence) => {
    expect(
      describeRecord({
        ...named,
        action: "created",
        draft: false,
        fields: [],
      }).sentence,
    ).toBe(sentence);
  });

  const entryOf = (records: ChangedRecord[]) =>
    describeEntry({
      id: "00000000-0000-4000-8000-000000000003",
      kind: "edit",
      madeAt: "2026-10-30T15:00:00.000Z",
      madeBy: "Fictional Person",
      records,
    }).map(({ sentence, names }) => ({ sentence, names }));
  const part = (
    kind: string,
    action: string,
    name: string | null,
    list: string | null = "Fictional Reading",
  ): ChangedRecord => ({
    kind,
    action,
    name,
    list,
    draft: false,
    fields: [],
  });

  it("puts a page added with its column in one line", () => {
    expect(
      entryOf([
        part("private-page", "created", "Fictional Reading", null),
        part("private-column", "created", "Pages"),
      ]),
    ).toEqual([
      {
        sentence:
          "added the private page Fictional Reading, with the column Pages",
        names: undefined,
      },
    ]);
  });

  it("puts a page removed with its columns and rows in one line, naming the columns", () => {
    expect(
      entryOf([
        part("private-page", "deleted", "Fictional Reading", null),
        part("private-column", "deleted", "Pages"),
        part("private-column", "deleted", "Title"),
        part("private-row", "deleted", null),
        part("private-row", "deleted", null),
      ]),
    ).toEqual([
      {
        sentence:
          "removed the private page Fictional Reading, with 2 columns (Pages, Title) and 2 rows",
        names: undefined,
      },
    ]);
  });

  it("names a page's columns under its line, with Show all, once there are too many to name in it", () => {
    const columns = Array.from(
      { length: 11 },
      (_, at) => `Column ${String(at + 1)}`,
    );
    expect(
      entryOf([
        part("private-page", "created", "Fictional Reading", null),
        ...columns.map((name) => part("private-column", "created", name)),
      ]),
    ).toEqual([
      {
        sentence: "added the private page Fictional Reading, with 11 columns",
        names: columns,
      },
    ]);
  });

  it("leaves apart a column of another page, and counts pages added alone", () => {
    expect(
      entryOf([
        part("private-page", "created", "Fictional Reading", null),
        part("private-page", "created", "Fictional Films", null),
        part("private-column", "created", "Pages", "Fictional Other"),
      ]),
    ).toEqual([
      {
        sentence: "added 2 private pages",
        names: ["Fictional Reading", "Fictional Films"],
      },
      {
        sentence: "added the column Pages on Fictional Other",
        names: undefined,
      },
    ]);
  });

  it("puts a list added with its choices in one line, naming them", () => {
    expect(
      entryOf([
        part("list", "created", "Fictional Sites", null),
        part("list-item", "created", "North", "Fictional Sites"),
        part("list-item", "created", "South", "Fictional Sites"),
      ]),
    ).toEqual([
      {
        sentence:
          "added the list Fictional Sites, with 2 choices (North, South)",
        names: undefined,
      },
    ]);
  });

  it("counts rows added together to their page", () => {
    const row: ChangedRecord = {
      kind: "private-row",
      action: "created",
      name: null,
      list: "Fictional Reading",
      draft: false,
      fields: [],
    };
    expect(
      describeEntry({
        id: "00000000-0000-4000-8000-000000000002",
        kind: "edit",
        madeAt: "2026-10-30T15:00:00.000Z",
        madeBy: "Fictional Person",
        records: [row, row],
      }).map(({ sentence }) => sentence),
    ).toEqual(["added 2 rows to Fictional Reading"]);
  });
});
