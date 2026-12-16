// SPDX-License-Identifier: Apache-2.0

// Unit tests for reading what a batch of records asks for once per thing asked, and for checking a
// record's column values as a change makes them.

import { describe, expect, it, vi } from "vitest";
import {
  checkPlanColumns,
  type ColumnReads,
  readOnce,
} from "./planning-records.ts";
import { askedOfDraft } from "./person-fields.ts";
import { type ColumnInfo, valueField } from "./values.ts";

describe("reading once", () => {
  it("reads each thing asked for once, however often it is asked for", async () => {
    const read = vi.fn((list: string, asked: string | null, had: unknown) =>
      Promise.resolve(`${list} ${String(asked)} ${String(had)}`),
    );
    const once = readOnce(read);

    const answers = [
      await once("feature-sizes", "small", undefined),
      await once("feature-sizes", "small", undefined),
      await once("feature-sizes", "large", undefined),
      await once("feature-sizes", "small", "small"),
      await once("feature-risks", "small", undefined),
    ];

    expect(answers[0]).toBe(answers[1]);
    expect(read.mock.calls).toEqual([
      ["feature-sizes", "small", undefined],
      ["feature-sizes", "large", undefined],
      ["feature-sizes", "small", "small"],
      ["feature-risks", "small", undefined],
    ]);
  });

  it("keeps a refusal, refusing each later ask for the same thing without reading again", async () => {
    const read = vi.fn((asked: string) =>
      Promise.reject(new Error(`Choose a ${asked} that is offered.`)),
    );
    const once = readOnce(read);

    await expect(once("size")).rejects.toThrow(
      "Choose a size that is offered.",
    );
    await expect(once("size")).rejects.toThrow(
      "Choose a size that is offered.",
    );
    expect(read).toHaveBeenCalledTimes(1);
  });
});

const column = (id: string, type: "choice" | "record" | "text") =>
  ({
    id,
    type,
    name: "Fictional Band",
    listId: "list-1",
    listRetired: false,
    multiple: true,
    required: false,
    linkedTable: type === "record" ? "people" : null,
  }) as unknown as ColumnInfo;

describe("the values a change to a record asks for", () => {
  const columns = [
    column("band", "choice"),
    column("site", "choice"),
    column("contact", "record"),
    column("remark", "text"),
  ];

  it("are the choices and linked records it changes, and none it keeps or whose checks read nothing", () => {
    const before = {
      [valueField("band")]: ["low"],
      [valueField("site")]: ["north"],
    };
    const after = {
      [valueField("band")]: ["high"],
      [valueField("site")]: ["north"],
      [valueField("contact")]: { people: ["ada"] },
      [valueField("remark")]: "Fictional remark",
    };

    expect(askedOfDraft(columns, after, before)).toEqual({
      values: { band: ["high"] },
      linked: { contact: ["ada"] },
    });
  });

  it("are none in a column it clears", () => {
    const before = {
      [valueField("band")]: ["low"],
      [valueField("contact")]: { people: ["ada"] },
    };

    expect(askedOfDraft(columns, {}, before)).toEqual({
      values: { band: [] },
      linked: { contact: [] },
    });
  });
});

describe("checking a record's values as a change makes them", () => {
  const reads = {
    reader: {},
    editor: { permissions: [], user: { id: "editor-1" } },
    columns: [column("band", "choice")],
    known: [{ id: "low", listId: "list-1", retired: true }],
    links: { hidden: { hides: false } },
  } as unknown as ColumnReads;
  const record = { [valueField("band")]: ["low"] };

  it("refuses a new record a choice retired since it was chosen", async () => {
    await expect(checkPlanColumns(reads, record, undefined)).rejects.toThrow(
      "Choose a Fictional Band that is offered.",
    );
  });

  it("keeps a retired choice the record had before", async () => {
    await expect(
      checkPlanColumns(reads, record, record),
    ).resolves.toBeUndefined();
  });
});
