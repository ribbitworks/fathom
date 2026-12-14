// SPDX-License-Identifier: Apache-2.0

// Tests for telling the maker's own private change from the submitted draft a discard takes away,
// what undoing it puts back as which, and what the history shows of it.

import { describe, expect, it } from "vitest";
import {
  type DiscardChange,
  discardRecordKey,
  shownInHistory,
  undoneParts,
  withOwnMarked,
} from "./discard-parts.ts";

const person = { recordType: "person", recordId: "person-1" };
const made = (
  field: string,
  oldValue: unknown,
  action: DiscardChange["action"] = "changed",
  recordId = person.recordId,
): DiscardChange => ({
  recordType: "person",
  recordId,
  action,
  field,
  oldValue,
});
const submittedOf = (
  action: DiscardChange["action"],
  fields: Record<string, unknown>,
) => new Map([[discardRecordKey(person), { action, fields }]]);
const renamed = submittedOf("changed", { preferredName: "Ada" });
const ownChange = (action: string, startedFrom: Record<string, unknown>) => [
  { ...person, action, startedFrom },
];

describe("the changes a discard records", () => {
  it("mark the fields the maker's change stood over the submitted draft with as theirs", () => {
    // Given the maker's change of start date over a submitted rename
    const own = ownChange("changed", { startDate: "2020-01-01" });

    // Then the discard took back the start date as theirs, and the name as the submitted draft's
    expect(
      withOwnMarked(
        [made("preferredName", "Ada"), made("startDate", "2021-02-01")],
        own,
        renamed,
      ),
    ).toEqual([
      made("preferredName", "Ada"),
      { ...made("startDate", "2021-02-01"), takesBackOwn: true },
    ]);
  });

  it("keep the submitted value of a field the maker's change hid", () => {
    const own = ownChange("changed", { preferredName: "Ada" });
    expect(
      withOwnMarked([made("preferredName", "Grace")], own, renamed),
    ).toEqual([
      { ...made("preferredName", "Grace"), takesBackOwn: true },
      made("preferredName", "Ada"),
    ]);
  });

  it("keep a submitted addition's values as taking the addition away", () => {
    // Given the maker's rename over a submitted addition, which the discard takes away
    const own = ownChange("created", { preferredName: "Ada" });
    const added = submittedOf("created", {
      preferredName: "Ada",
      employeeId: "E1",
    });

    expect(
      withOwnMarked(
        [
          made("preferredName", "Grace", "deleted"),
          made("employeeId", "E1", "deleted"),
        ],
        own,
        added,
      ),
    ).toEqual([
      { ...made("preferredName", "Grace", "deleted"), takesBackOwn: true },
      made("preferredName", "Ada", "deleted"),
      made("employeeId", "E1", "deleted"),
    ]);
  });

  it("mark every field where the maker's change holds the whole draft", () => {
    const own = ownChange("changed", {});
    expect(withOwnMarked([made("startDate", null)], own, renamed)).toEqual([
      { ...made("startDate", null), takesBackOwn: true },
    ]);
  });

  it("keep the submitted draft under a change of the maker's doing another thing", () => {
    // Given the maker's removal over a submitted rename, which the discard brings back as live
    const own = ownChange("deleted", { preferredName: "Ada" });

    // Then the removal is theirs, and the rename is kept as the change it was
    expect(
      withOwnMarked(
        [
          made("preferredName", null, "created"),
          made("startDate", null, "created"),
        ],
        own,
        renamed,
      ),
    ).toEqual([
      { ...made("preferredName", null, "created"), takesBackOwn: true },
      made("preferredName", "Ada"),
      { ...made("startDate", null, "created"), takesBackOwn: true },
    ]);
  });

  it("keep a submitted removal under the maker's change as taking the removal away", () => {
    // Given the maker's rename over a submitted removal, which the discard takes away
    const own = ownChange("changed", {});

    // Then the rename is theirs, and the removal is kept as bringing the record back
    expect(
      withOwnMarked(
        [made("preferredName", "Grace")],
        own,
        submittedOf("deleted", {}),
      ),
    ).toEqual([
      { ...made("preferredName", "Grace"), takesBackOwn: true },
      made("preferredName", null, "created"),
    ]);
  });

  it("mark those of a change doing what the submitted draft does, field by field", () => {
    const own = ownChange("deleted", { startDate: null });
    expect(
      withOwnMarked(
        [made("preferredName", "Ada")],
        own,
        submittedOf("deleted", {}),
      ),
    ).toEqual([made("preferredName", "Ada")]);
  });

  it("mark the maker's fields of a change over no submitted draft, keeping nothing more", () => {
    const own = ownChange("changed", { startDate: "2020-01-01" });
    expect(
      withOwnMarked([made("startDate", "2021-02-01")], own, new Map()),
    ).toEqual([{ ...made("startDate", "2021-02-01"), takesBackOwn: true }]);
  });

  it("mark none of a record the maker had no change to", () => {
    const own = ownChange("changed", {});
    expect(
      withOwnMarked(
        [made("startDate", null, "changed", "person-2")],
        own,
        renamed,
      ),
    ).toEqual([made("startDate", null, "changed", "person-2")]);
  });
});

describe("undoing a discard", () => {
  const row = (
    field: string,
    takesBackOwn: boolean,
    action = "deleted",
    recordId = "person-1",
  ) => ({ recordType: "person", recordId, action, field, takesBackOwn });

  it("puts the maker's own change back over a submitted addition put back, as a change to it", () => {
    const name = row("preferredName", false);
    const own = row("preferredName", true);
    expect(undoneParts([name, own])).toEqual({
      submitted: [name],
      own: [{ ...own, action: "changed" }],
    });
  });

  it("puts a removal of the maker's back as a removal over the submitted draft", () => {
    const name = row("preferredName", false, "changed");
    const own = row("preferredName", true, "created");
    expect(undoneParts([name, own])).toEqual({ submitted: [name], own: [own] });
  });

  it("puts the maker's own change back as it was where nothing submitted is put back", () => {
    const own = row("preferredName", true, "deleted", "person-2");
    expect(undoneParts([row("startDate", false), own])).toEqual({
      submitted: [row("startDate", false)],
      own: [own],
    });
  });
});

describe("a discard in the history", () => {
  const row = (
    field: string,
    takesBackOwn: boolean,
    changeSetId = "set-1",
  ) => ({
    ...person,
    changeSetId,
    field,
    takesBackOwn,
  });
  const rows = [
    row("preferredName", true),
    row("preferredName", false),
    row("startDate", true),
  ];

  it("shows its maker a field once, with the submitted value, and the values only they held", () => {
    expect(shownInHistory(rows, (set) => set === "set-1")).toEqual([
      row("preferredName", false),
      row("startDate", true),
    ]);
  });

  it("shows others only what was submitted", () => {
    expect(shownInHistory(rows, () => false)).toEqual([
      row("preferredName", false),
    ]);
  });
});
