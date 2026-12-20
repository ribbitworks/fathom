// SPDX-License-Identifier: Apache-2.0

// Tests for working out which drafts of columns approving or rejecting a feature's draft includes,
// and whether the approver's role approves them.

import { approvableKinds, type Field } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { decisionFor, needsOtherApproval } from "./draft-decisions.ts";
import { noDrafts, usedDrafts, usingDrafts } from "./drafts.ts";
import { type RecordNode, recordNode } from "./record-drafts.ts";
import {
  bothLists as lists,
  draftToDecide as waiting,
} from "./test-draft-lists.ts";

describe("drafts of features that use drafts of columns", () => {
  // A number column drafted to be added to Features.
  const score: Field = {
    id: "f4",
    keyNumber: 1,
    name: "Fictional Score",
    type: "number" as const,
    listId: null,
    visibility: "general",
    multiple: false,
    required: false,
    table: "features",
    draft: { ...waiting, action: "created", changed: [], live: {} },
  };
  const feature = (
    id: string,
    values: Record<string, string[]>,
    draft: Partial<NonNullable<RecordNode["draft"]>> = {},
  ) =>
    recordNode(
      "feature",
      {
        id,
        values,
        draft: {
          ...waiting,
          action: "changed",
          changed: Object.keys(values),
          live: {},
          uses: [],
          ...draft,
        },
      },
      `the feature ${id}`,
    );
  // Given features scored in the new column, one published and one not, and one given a new choice;
  // a number is no choice, so the draft names the column only among what it changes
  const scored = feature("scored", {}, { changed: ["f4"] });
  const mine = feature("mine", {}, { changed: ["f4"], unpublished: true });
  const chosen = feature("chosen", { f3: ["e"] });
  const columns = { fields: [score], records: [scored, mine, chosen] };
  const records = (...ids: string[]) =>
    ids.map((id) => ({ type: "feature" as const, id }));

  it("approves the new column or choice a feature is given with it", () => {
    expect(
      usedDrafts(
        { ...noDrafts(), records: records("scored", "chosen") },
        lists,
        columns,
      ),
    ).toEqual({ ...noDrafts(), choices: ["e"], columns: ["f4"] });
  });

  it("rejects the published features given a column with it", () => {
    expect(
      usingDrafts({ ...noDrafts(), columns: ["f4"] }, lists, columns),
    ).toEqual({ ...noDrafts(), records: records("scored") });
  });

  it("approves a feature with its new column for a role that approves features", () => {
    const decision = decisionFor(
      "approve",
      { ...noDrafts(), records: records("scored") },
      approvableKinds(["features:approve", "people:view"]),
      lists,
      columns,
    );
    expect(decision.beyondRole).toBeUndefined();
    expect(decision.included).toEqual(["adding the column Fictional Score"]);
  });

  it("leaves approving a feature and its column to another approver for a role that decides the feature alone", () => {
    const decision = decisionFor(
      "approve",
      { ...noDrafts(), records: records("scored") },
      ["feature"],
      lists,
      columns,
    );
    expect(decision.beyondRole).toEqual(["adding the column Fictional Score"]);
  });

  it("rejects the feature alone, leaving its column waiting, as a person's draft leaves its column", () => {
    const decision = decisionFor(
      "reject",
      { ...noDrafts(), records: records("scored") },
      ["feature"],
      lists,
      columns,
    );
    expect(decision.named).toEqual(["the feature scored"]);
    expect(decision.included).toBeUndefined();
    expect(decision.beyondRole).toBeUndefined();
  });

  it("marks the feature for another approver only for a role that can't approve its column", () => {
    const scoredOnly = { ...noDrafts(), records: records("scored") };
    expect(needsOtherApproval(scoredOnly, ["feature"], lists, columns)).toBe(
      true,
    );
    expect(
      needsOtherApproval(
        scoredOnly,
        ["feature", "field on features"],
        lists,
        columns,
      ),
    ).toBe(false);
  });

  it("marks the feature for another approver when this account changed its column", () => {
    const mineToo = {
      ...columns,
      fields: [
        {
          ...score,
          draft: {
            ...waiting,
            action: "created" as const,
            changed: [],
            live: {},
            needsOtherApprover: true as const,
          },
        },
      ],
    };
    expect(
      needsOtherApproval(
        { ...noDrafts(), records: records("scored") },
        ["feature", "field on features"],
        lists,
        mineToo,
      ),
    ).toBe(true);
  });
});
