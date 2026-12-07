// SPDX-License-Identifier: Apache-2.0

// Tests for the names and order of People's built-in columns, and the text a change history search
// looks in.

import { describe, expect, it } from "vitest";
import {
  builtInColumnNames,
  builtInFieldNames,
  type ChangedRecord,
  recordSearchText,
} from "./changes.ts";

const record = (changed: Partial<ChangedRecord>): ChangedRecord => ({
  kind: "person",
  action: "changed",
  name: null,
  list: null,
  fields: [],
  draft: false,
  ...changed,
});

describe("People's built-in columns", () => {
  it("start in the order People shows them", () => {
    expect([...builtInColumnNames.values()]).toEqual([
      "Name",
      "ID",
      "Position",
      "Has reports",
      "State",
      "Start",
      "End",
      "Next change",
      "Reports to",
      "Reporting since",
      "Reporting team",
      "Feature teams",
    ]);
  });

  it("are named as the history names them, beside the details People's table doesn't show", () => {
    expect(builtInFieldNames.get("isManager")).toBe("Has reports");
    expect(builtInFieldNames.get("teamName")).toBe("Team name");
    expect(builtInFieldNames.get("positionFrom")).toBe("Position since");
    expect(builtInColumnNames.has("teamName")).toBe(false);
  });
});

describe("recordSearchText", () => {
  it("holds a record's name, list, columns, and text values, leaving out yes, no, and empty", () => {
    expect(
      recordSearchText(
        record({
          name: "Fictional Person",
          list: "Sites",
          fields: [
            {
              field: "value",
              column: "Site",
              oldValue: "North",
              newValue: ["South", "East"],
            },
            { field: "retired", oldValue: false, newValue: null },
          ],
        }),
      ),
    ).toBe("Fictional Person Sites Site North South East ");
  });

  it("holds nothing for a record with no name, list, or fields", () => {
    expect(recordSearchText(record({}))).toBe(" ");
  });
});
