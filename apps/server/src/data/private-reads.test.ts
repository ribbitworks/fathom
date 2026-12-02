// SPDX-License-Identifier: Apache-2.0

// Unit tests for which states a user's private changes are read with.

import { describe, expect, it } from "vitest";
import { statesNeeded } from "./private-reads.ts";

const none = { lists: false, columns: false, records: false };

describe("the states private changes are read with", () => {
  it.each(["person", "feature-team"])(
    "reads none of them for a change of a %s alone",
    (type) => {
      expect(statesNeeded([type])).toEqual(none);
    },
  );

  it("reads the lists for a planned hire's change, since an unnamed hire is named by its position", () => {
    expect(statesNeeded(["planned-hire"])).toEqual({ ...none, lists: true });
  });

  it.each(["list", "list-item", "choice-order"])(
    "reads the lists for a change of a %s",
    (type) => {
      expect(statesNeeded(["person", type])).toEqual({ ...none, lists: true });
    },
  );

  it("reads the columns, and the lists they draw on, for a column's change", () => {
    expect(statesNeeded(["field"])).toEqual({
      lists: true,
      columns: true,
      records: false,
    });
  });

  it.each(["feature", "project", "allocation", "planning-settings"])(
    "reads the plan's records for a change of a %s",
    (type) => {
      expect(statesNeeded([type])).toEqual({ ...none, records: true });
    },
  );

  it("reads every state needed by the kinds changed together", () => {
    expect(statesNeeded(["planned-hire", "field", "feature"])).toEqual({
      lists: true,
      columns: true,
      records: true,
    });
  });

  it("reads nothing for no changes", () => {
    expect(statesNeeded([])).toEqual(none);
  });
});
