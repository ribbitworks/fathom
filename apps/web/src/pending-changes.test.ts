// SPDX-License-Identifier: Apache-2.0

// Tests for the draft a changed record is shown with until the server has saved it.

import { describe, expect, it } from "vitest";
import { withPendingChange } from "./pending-changes.ts";

const column = "c1";

interface Row {
  id: string;
  name: string;
  size: string | null;
  values: Record<string, string[]>;
  texts: Record<string, string>;
  draft?: {
    action: string;
    state?: string;
    unpublished?: boolean;
    takesBack?: boolean | undefined;
    changed: readonly string[];
    live: Record<string, unknown>;
  };
}

const row = (more: Partial<Row> = {}): Row => ({
  id: "r1",
  name: "Old",
  size: null,
  values: { [column]: ["a"] },
  texts: {},
  ...more,
});

const drafted = (
  record: Row,
  next: Partial<Row>,
  change: object,
): Row["draft"] =>
  withPendingChange(record, { ...record, ...next }, change).draft;

const own = (changed: string[], live: Record<string, unknown>) => ({
  action: "changed",
  state: "waiting",
  unpublished: true,
  changed,
  live,
});

describe("a change to a record with no draft", () => {
  it("drafts the field, private, with its old value as live", () => {
    expect(drafted(row(), { name: "New" }, { name: "New" })).toMatchObject({
      action: "changed",
      state: "waiting",
      unpublished: true,
      changed: ["name"],
      live: { name: "Old" },
    });
  });

  it("drafts a column by its identifier, with its old value in the column's map", () => {
    expect(
      drafted(
        row(),
        { values: { [column]: ["b"] } },
        { values: { [column]: ["b"] } },
      ),
    ).toMatchObject({
      changed: [column],
      live: { values: { [column]: ["a"] } },
    });
  });

  it("leaves out the old value of a column never filled in", () => {
    expect(
      drafted(row(), { texts: { t1: "Hi" } }, { texts: { t1: "Hi" } }),
    ).toMatchObject({ changed: ["t1"], live: { texts: {} } });
  });

  it("gives a kind with no added columns, such as a milestone, no maps of them", () => {
    const milestone: Omit<Row, "values" | "texts"> = {
      id: "r1",
      name: "Old",
      size: null,
    };
    expect(
      withPendingChange(
        milestone,
        { ...milestone, name: "New" },
        { name: "New" },
      ).draft?.live,
    ).toEqual({ name: "Old" });
  });

  it("drafts nothing where no value changes", () => {
    expect(
      drafted(row(), {}, { name: "Old", size: undefined }),
    ).toBeUndefined();
    expect(drafted(row(), { size: "" }, { size: "" })).toBeUndefined();
  });
});

describe("a change to the user's own unpublished draft", () => {
  it("no longer takes back the published draft once it changes a value", () => {
    const record = row({ draft: { ...own([], {}), takesBack: true } });
    const draft = drafted(record, { name: "New" }, { name: "New" });
    expect(draft).toMatchObject({ changed: ["name"], unpublished: true });
    expect(draft?.takesBack).toBeUndefined();
  });

  it("adds the field, keeping the live value of one already changed", () => {
    const record = row({ name: "New", draft: own(["name"], { name: "Old" }) });
    expect(
      drafted(
        record,
        { name: "Newer", size: "M" },
        { name: "Newer", size: "M" },
      ),
    ).toMatchObject({
      changed: ["name", "size"],
      live: { name: "Old", size: null },
    });
  });

  it("drops a field put back to its live value, and the draft with it", () => {
    const record = row({ name: "New", draft: own(["name"], { name: "Old" }) });
    const back = withPendingChange(
      record,
      { ...record, name: "Old" },
      {
        name: "Old",
      },
    );
    expect("draft" in back).toBe(false);
  });
});

describe("fields that mean one thing together", () => {
  const target = [["targetStreamId", "targetCycle"]];
  const feature = {
    ...row(),
    targetStreamId: "s1",
    targetCycle: "2027-01-01",
  };

  it("are all drafted when one changes, each with its live value", () => {
    expect(
      withPendingChange(
        feature,
        { ...feature, targetCycle: "2027-04-01" },
        { targetCycle: "2027-04-01" },
        target,
      ).draft,
    ).toMatchObject({
      changed: ["targetStreamId", "targetCycle"],
      live: { targetStreamId: "s1", targetCycle: "2027-01-01" },
    });
  });

  it("are dropped together, once every one is back to its live value", () => {
    const changed = {
      ...feature,
      targetCycle: "2027-04-01",
      draft: own(["targetStreamId", "targetCycle"], {
        targetStreamId: "s1",
        targetCycle: "2027-01-01",
      }),
    };
    const back = withPendingChange(
      changed,
      { ...changed, targetCycle: "2027-01-01" },
      { targetCycle: "2027-01-01" },
      target,
    );
    expect("draft" in back).toBe(false);
  });
});

// A target's schedule and cycle both moved, then its cycle alone put back.
it("keeps both fields of a target drafted while one still differs", () => {
  const moved = {
    ...row(),
    targetStreamId: "s2",
    targetCycle: "2027-04-01",
    draft: own(["targetStreamId", "targetCycle"], {
      targetStreamId: "s1",
      targetCycle: "2027-01-01",
    }),
  };
  expect(
    withPendingChange(
      moved,
      { ...moved, targetCycle: "2027-01-01" },
      { targetCycle: "2027-01-01" },
      [["targetStreamId", "targetCycle"]],
    ).draft.changed,
  ).toEqual(["targetStreamId", "targetCycle"]);
});

describe("a choice column never filled in", () => {
  it("is live as an empty list, as the server gives it", () => {
    expect(
      drafted(
        row(),
        { values: { [column]: ["a"], c2: ["x"] } },
        { values: { c2: ["x"] } },
      ),
    ).toMatchObject({ changed: ["c2"], live: { values: { c2: [] } } });
  });
});

describe("a change the page can't tell the draft of", () => {
  it.each([
    ["someone else's draft", { ...own(["size"], {}), unpublished: false }],
    ["a rejected draft", { ...own(["size"], {}), state: "rejected" }],
    [
      "a record only drafted to be added",
      { ...own([], {}), action: "created" },
    ],
  ])("leaves %s as it was, waiting for the server", (_what, draft) => {
    const record = row({ draft });
    expect(drafted(record, { name: "New" }, { name: "New" })).toBe(draft);
  });

  it("waits for a field the record doesn't hold", () => {
    expect(drafted(row(), {}, { managerId: "m1" })).toBeUndefined();
  });
});

describe("a field the record holds in another shape", () => {
  it("is drafted by the value it is held as", () => {
    const sized = (record: Row) => ({ sizeId: record.size });
    const record = row({ size: "s" });
    expect(
      withPendingChange(
        record,
        { ...record, size: "m" },
        { sizeId: "m" },
        [],
        sized,
      ).draft,
    ).toMatchObject({ changed: ["sizeId"], live: { sizeId: "s" } });
  });
});
