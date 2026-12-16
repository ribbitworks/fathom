// SPDX-License-Identifier: Apache-2.0

// Tests for an allocation's draft in words: its work and months as drafted, its name, and each
// drafted allocation as the Drafts page lists it.

import type { Allocations } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  allocationSubject,
  draftedAllocations,
  draftedWorkPhrase,
} from "./allocation-draft-words.ts";
import { phraseText } from "./phrase.tsx";

const waiting = {
  state: "waiting" as const,
  madeBy: "Fictional Manager",
  madeAt: null,
};

const allocations: Allocations = {
  allocations: [
    {
      id: "a-1",
      personId: "p-casey",
      plannedHireId: null,
      featureId: "f-checkout",
      activityId: null,
      months: { "2027-03": 50 },
      draft: {
        action: "changed",
        months: { "2027-03": 25, "2027-05": null },
        ...waiting,
      },
    },
    {
      id: "a-2",
      personId: null,
      plannedHireId: "h-tester",
      featureId: "f-checkout",
      activityId: null,
      months: { "2027-04": 100 },
    },
    {
      id: "a-3",
      personId: "p-gone",
      plannedHireId: null,
      featureId: "f-checkout",
      activityId: null,
      months: { "2027-04": 100 },
      draft: { action: "deleted", months: {}, ...waiting },
    },
  ],
  features: [
    {
      id: "f-checkout",
      name: "Checkout",
      meaning: "in-progress",
      colour: null,
    },
  ],
  activities: [],
};

describe("an allocation's draft in words", () => {
  it("names its work and only the months it changes, a month it stops as 0%", () => {
    expect(
      phraseText(
        draftedWorkPhrase({
          name: "Checkout",
          colour: "teal",
          before: { "2027-03": 25, "2027-04": 75 },
          draft: {
            action: "changed",
            months: { "2027-03": 25, "2027-04": 50, "2027-06": null },
          },
        }),
      ),
    ).toBe("Checkout 50% from Apr 2027 to May 2027; 0% from Jun 2027");
  });

  it("says work taken off", () => {
    expect(
      phraseText(
        draftedWorkPhrase({
          name: "Checkout",
          colour: null,
          before: { "2027-03": 25 },
          draft: { action: "deleted", months: {} },
        }),
      ),
    ).toBe("Checkout taken off");
  });

  it("names the allocation as its person on its work, or its work alone", () => {
    expect(allocationSubject("Casey Fictional", "Checkout")).toBe(
      "Casey Fictional on Checkout",
    );
    expect(allocationSubject(undefined, "Checkout")).toBe("Checkout");
  });

  it("lists each drafted allocation with its name and what its draft makes of it", () => {
    const listed = draftedAllocations(allocations, (holder) =>
      holder === "p-casey" ? "Casey Fictional" : undefined,
    );
    expect(
      listed.map(({ allocation, name, details }) => [
        allocation.id,
        name,
        phraseText(details),
      ]),
    ).toEqual([
      [
        "a-1",
        "Casey Fictional on Checkout",
        "Checkout 25% from Mar 2027 to Apr 2027; 0% from May 2027",
      ],
      ["a-3", "Checkout", "Checkout taken off"],
    ]);
  });

  it("names the months a change goes back to", () => {
    const [changed] = draftedAllocations(allocations, () => undefined);
    expect(changed && phraseText(changed.setBack)).toBe(
      "Checkout 50% from Mar 2027 to Apr 2027; 50% from May 2027",
    );
  });
});
