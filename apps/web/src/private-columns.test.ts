// SPDX-License-Identifier: Apache-2.0

// Tests for what a private page's column place sends and answers, with the server simulated.

import { afterEach, describe, expect, it, vi } from "vitest";
import { pagePlace, withPageColumns } from "./private-columns.ts";
import { privateField } from "./private-table.ts";
import {
  dueField,
  followUps,
  nameField,
  pageId,
  pagePath,
} from "./test-private-pages.ts";
import { changesSent, serverAnswers } from "./test-support.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

const changeSetId = "40000000-0000-4000-8000-000000000001";
const page = followUps([]);
const place = pagePlace({ id: pageId, nameColumn: nameField }, []);
const common = {
  id: dueField,
  listId: null,
  visibility: "general" as const,
  multiple: false,
};

const answering = (path: string, saved: typeof page) =>
  serverAnswers({
    [path]: () => Response.json({ page: saved, changeSetId }),
  });

describe("a private page's columns", () => {
  it("are never made required, as only the column naming each row is", () => {
    expect(place.canBeRequired("text")).toBe(false);
    expect(place.kept).toBe(nameField);
  });

  it("keep their unit, table and calculation when moved to another class", async () => {
    const fetch = answering(`PUT ${pagePath}/columns/${dueField}`, page);
    const duration = privateField(
      { ...common, name: "Length", type: "duration", unit: "wk" },
      nameField,
    );
    const record = privateField(
      { ...common, name: "Mentor", type: "record", linkedTable: "people" },
      nameField,
    );
    const calculation = {
      start: { column: dueField },
      add: { length: { amount: 2, unit: "wk" as const } },
    };
    const followUp = privateField(
      { ...common, name: "Follow up", type: "calculated_date", calculation },
      nameField,
    );
    expect(await place.moveClass(duration, "personal")).toBe(changeSetId);
    await place.moveClass(record, "personal");
    await place.moveClass(followUp, "personal");
    expect(changesSent(fetch).map(([, request]) => request)).toEqual([
      expect.objectContaining({ unit: "wk", visibility: "personal" }),
      expect.objectContaining({
        linkedTable: "people",
        visibility: "personal",
      }),
      expect.objectContaining({ calculation, visibility: "personal" }),
    ]);
  });

  it("fail to save when the answer leaves out the column saved", async () => {
    answering(`PUT ${pagePath}/columns/${dueField}`, { ...page, columns: [] });
    await expect(
      place.change(dueField, {
        name: "Needed",
        type: "date",
        visibility: "general",
        multiple: false,
        required: false,
      }),
    ).rejects.toThrow("The saved column wasn't answered");
  });

  it("stay as they are when only their order is changed", () => {
    expect(withPageColumns(page, ({ order }) => ({ order }))).toBe(page);
  });
});
