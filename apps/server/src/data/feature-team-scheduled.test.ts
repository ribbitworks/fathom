// SPDX-License-Identifier: Apache-2.0

// Unit tests for a team's drafted fields as joining and leaving days come while the draft waits.

import { describe, expect, it } from "vitest";
import { afterMoves } from "./feature-team-scheduled.ts";

const joins = (memberId: string) => ({ memberId, member: true });
const leaves = (memberId: string) => ({ memberId, member: false });

describe("a team's drafted fields", () => {
  it("follow who joins and leaves", () => {
    expect(
      afterMoves({ members: ["ana", "ben"] }, [leaves("ben"), joins("cal")]),
    ).toEqual({ members: ["ana", "cal"] });
  });

  it("have no lead once their lead leaves", () => {
    const fields = {
      members: ["ana", "ben"],
      leadId: "ben",
      leadFrom: { ben: "2027-03-01" },
    };

    expect(afterMoves(fields, [leaves("ben")])).toEqual({
      members: ["ana"],
      leadId: null,
      leadFrom: null,
    });
  });

  it("keep a lead who stays", () => {
    const fields = { members: ["ana", "ben"], leadId: "ana" };

    expect(afterMoves(fields, [leaves("ben")])).toEqual({
      members: ["ana"],
      leadId: "ana",
    });
  });

  it("have no lead once their lead leaves, where they change only the lead", () => {
    expect(afterMoves({ leadId: "ben" }, [leaves("ben")])).toEqual({
      leadId: null,
    });
  });

  it("are as they were where they change neither members nor lead", () => {
    const fields = { name: "Fictional Team" };

    expect(afterMoves(fields, [joins("ana")])).toEqual(fields);
  });
});
