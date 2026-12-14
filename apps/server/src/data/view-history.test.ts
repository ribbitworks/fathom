// SPDX-License-Identifier: Apache-2.0

// Tests for what undoing a change set puts back of a saved view's name and scope.

import { describe, expect, it } from "vitest";
import { namedBack } from "./view-history.ts";

describe("namedBack", () => {
  const now = { name: "Later", scope: "shared" };

  it("is the whole of a deleted view put back", () => {
    expect(
      namedBack(
        undefined,
        new Map<string, unknown>([
          ["name", "Earlier"],
          ["scope", "shared"],
          ["definition", {}],
        ]),
      ),
    ).toEqual({ name: "Earlier", scope: "shared" });
  });

  it("is nothing when undoing a view's making, which deletes it", () => {
    expect(
      namedBack(
        now,
        new Map([
          ["name", null],
          ["scope", null],
        ]),
      ),
    ).toBeUndefined();
  });

  it("is the name renamed back, with the scope as it is now", () => {
    expect(namedBack(now, new Map([["name", "Earlier"]]))).toEqual({
      name: "Earlier",
      scope: "shared",
    });
  });

  it("is the scope put back, with the name as it is now", () => {
    expect(namedBack(now, new Map([["scope", "personal"]]))).toEqual({
      name: "Later",
      scope: "personal",
    });
  });

  it("is nothing when only the view's filters go back", () => {
    expect(namedBack(now, new Map([["definition", {}]]))).toBeUndefined();
  });
});
