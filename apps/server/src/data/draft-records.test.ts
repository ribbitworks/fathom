// SPDX-License-Identifier: Apache-2.0

// Unit tests for the draft rules every kind of record shares: the action between two versions, a
// rejection's change, refusing to resubmit a draft that wasn't rejected, and a private change's own
// fields.

import { togetherIn } from "./together.ts";
import { describe, expect, it } from "vitest";
import { ConflictError } from "../errors.ts";
import {
  actionTo,
  type Draft,
  rejectedField,
  rejectionChange,
  requireRejected,
  ownPart,
  shownDrafted,
  shownWithBeneath,
  startedFrom,
  touchedIn,
  withOwnFields,
} from "./draft-records.ts";

const waiting: Draft = {
  action: "changed",
  fields: { name: "Fictional Team" },
  state: "waiting",
  reason: null,
  sequence: 1,
};
const rejected = (reason: string): Draft => ({
  ...waiting,
  state: "rejected",
  reason,
});

describe("a private change over a submitted draft, shown by one rule", () => {
  // Hides any change to a secret, as each rule hides what a reader isn't told of
  const show = (one: Draft): Draft | undefined => {
    if (!("secret" in one.fields)) return one;
    const fields = { ...one.fields };
    delete fields.secret;
    return Object.keys(fields).length === 0
      ? undefined
      : { ...one, fields, reason: null };
  };
  const over = (fields: Draft["fields"], shared: Draft["fields"]): Draft => ({
    ...rejected("Fictional reason"),
    fields,
    unpublished: true,
    shared: { ...waiting, fields: shared },
  });

  it.each([
    [
      "leaves the hidden part out of both",
      over({ name: "Mine", secret: 1, note: "a" }, { secret: 1, note: "a" }),
      { name: "Mine", note: "a" },
      { note: "a" },
    ],
    [
      "stands alone over one wholly hidden",
      over({ name: "Mine", secret: 1 }, { secret: 1 }),
      { name: "Mine" },
      undefined,
    ],
    [
      "takes back all that is shown of one it leaves nothing else of",
      over({ secret: 1 }, { secret: 1, note: "a" }),
      {},
      { note: "a" },
    ],
  ])("%s, keeping its own reason", (_case, draft, fields, beneath) => {
    const shown = shownWithBeneath(draft, show);
    expect(shown?.fields).toEqual(fields);
    expect(shown?.shared?.fields).toEqual(beneath);
    expect(shown?.reason).toBe("Fictional reason");
  });

  it.each([
    ["it only repeats", over({ secret: 1 }, { secret: 1 })],
    ["it takes back", over({}, { secret: 1 })],
  ])("is no draft over one wholly hidden that %s", (_case, draft) => {
    expect(shownWithBeneath(draft, show)).toBeUndefined();
  });

  it("gives no reason where its own change holds something hidden", () => {
    const draft = over({ name: "Mine", secret: 2 }, { secret: 1 });
    expect(shownWithBeneath(draft, show)?.reason).toBeNull();
  });

  it("is its maker's own part in the fields it differs in, or whole by another action", () => {
    const changed = over({ name: "Mine", note: "a" }, { note: "a" });
    expect(ownPart(changed).fields).toEqual({ name: "Mine" });
    const removal: Draft = { ...changed, action: "deleted", fields: {} };
    expect(ownPart(removal)).not.toHaveProperty("shared");
  });
});

describe("the action between two versions of a record", () => {
  it.each([
    ["created", undefined, { name: "Fictional" }],
    ["changed", { name: "Fictional" }, { name: "Fictional Team" }],
    ["deleted", { name: "Fictional" }, undefined],
  ] as const)("is %s", (action, before, after) => {
    expect(actionTo(before, after)).toBe(action);
  });
});

describe("a rejection's change", () => {
  it("records the reason over a draft waiting for approval", () => {
    expect(
      rejectionChange("person", "p1", waiting, "Not yet", "personal"),
    ).toEqual([
      {
        recordType: "person",
        recordId: "p1",
        action: "changed",
        field: rejectedField,
        tier: "personal",
        oldValue: null,
        newValue: "Not yet",
        draft: true,
      },
    ]);
  });

  it("records the new reason over one rejected for another", () => {
    expect(
      rejectionChange(
        "field",
        "f1",
        rejected("Too early"),
        "Not yet",
        "general",
      ),
    ).toMatchObject([{ oldValue: "Too early", newValue: "Not yet" }]);
  });

  it("records nothing for one rejected for the same reason", () => {
    expect(
      rejectionChange("field", "f1", rejected("Not yet"), "Not yet", "general"),
    ).toEqual([]);
  });
});

describe("resubmitting a draft", () => {
  it("is refused for no draft, or one waiting for approval", () => {
    expect(() => {
      requireRejected(undefined);
    }).toThrow(ConflictError);
    expect(() => {
      requireRejected(waiting);
    }).toThrow("Only a rejected draft can be resubmitted.");
  });

  it("is allowed for a rejected draft", () => {
    expect(() => {
      requireRejected(rejected("Not yet"));
    }).not.toThrow();
  });
});

describe("a private change over the published draft", () => {
  const row = (
    action: Draft["action"],
    fields: Record<string, unknown>,
    started: Record<string, unknown>,
  ) => ({
    recordType: "feature-team",
    recordId: "t1",
    userId: "u1",
    setId: "s1",
    action,
    fields,
    startedFrom: started,
    since: new Date(0),
    reason: null,
    writtenAt: new Date(0),
    sequence: 2,
  });
  const published: Draft = {
    ...waiting,
    fields: { name: "Fictional Later", lead: "p2" },
  };

  it("puts its maker's fields over the published draft's others", () => {
    expect(
      withOwnFields(
        published,
        row(
          "changed",
          { name: "Fictional Team", colour: "teal" },
          {
            colour: null,
          },
        ),
      ),
    ).toMatchObject({
      action: "changed",
      fields: { name: "Fictional Later", lead: "p2", colour: "teal" },
      unpublished: true,
      sequence: 2,
    });
  });

  it("takes back a field its maker returned to the live value", () => {
    expect(
      withOwnFields(
        published,
        row(
          "changed",
          { name: "Fictional Team" },
          {
            lead: "p2",
          },
        ),
      )?.fields,
    ).toEqual({ name: "Fictional Later" });
  });

  it("wants no draft once it leaves none of the published draft's fields", () => {
    expect(
      withOwnFields(
        published,
        row("changed", {}, { name: "Fictional Team", lead: "p2" }),
      ),
    ).toBeUndefined();
  });

  it.each([
    ["was discarded", undefined],
    ["became a removal", { ...published, action: "deleted", fields: {} }],
  ] as const)(
    "keeps only its own fields once the published draft it was made over %s",
    (_, under) => {
      expect(
        withOwnFields(
          under,
          row(
            "changed",
            { name: "Fictional Copied", lead: "p1" },
            { lead: "p2" },
          ),
        )?.fields,
      ).toEqual({ lead: "p1" });
    },
  );

  it.each([
    ["names no field of its own", published, row("changed", { name: "A" }, {})],
    ["removes the record", published, row("deleted", {}, { name: "B" })],
    [
      "adds a record no published draft does now",
      undefined,
      row("created", { name: "A", lead: "p1" }, { name: "B" }),
    ],
  ])("holds the whole draft when it %s", (_, under, change) => {
    expect(withOwnFields(under, change)?.fields).toEqual(change.fields);
  });
});

describe("the fields several drafts change", () => {
  it("lists each field once, by each draft's own action, in the order they come", () => {
    const live = { name: "Fictional Gadget", description: null, size: 3 };

    const fields = touchedIn(live, [
      {
        action: "changed",
        fields: { size: 4 },
        state: "waiting",
        reason: null,
        sequence: 1,
      },
      {
        action: "deleted",
        fields: {},
        state: "waiting",
        reason: null,
        sequence: 1,
      },
    ]);

    expect(fields).toEqual(["size", "name"]);
  });
});

describe("a field cleared to nothing in a private change", () => {
  it("is its maker's own, though nothing and no value read alike", () => {
    expect(
      startedFrom(
        {},
        { fields: { name: "Fictional Renamed", leadId: null } },
        { fields: { name: "Fictional Team" } },
        { fields: { name: "Fictional Team" } },
        { leadId: "p1" },
      ),
    ).toEqual({ name: "Fictional Team", leadId: "p1" });
  });

  it("leaves no draft once its maker wants none, a cleared field included", () => {
    const published: Draft = {
      ...waiting,
      fields: { name: "Fictional Team", leadId: null },
    };
    const wanted = { fields: {} };
    const own = startedFrom({}, wanted, published, published, undefined);

    expect(Object.keys(own).sort()).toEqual(["leadId", "name"]);
    expect(
      withOwnFields(published, {
        recordType: "feature-team",
        recordId: "t1",
        userId: "u1",
        setId: "s1",
        action: "changed",
        fields: {},
        startedFrom: own,
        since: new Date(0),
        reason: null,
        writtenAt: new Date(0),
        sequence: 2,
      }),
    ).toBeUndefined();
  });
});

describe("the values a private change started from", () => {
  const seen = { fields: { name: "Fictional Team", lead: "p2" } };

  it("records each field the change makes differ, from the published draft or the live record", () => {
    expect(
      startedFrom(
        {},
        { fields: { name: "Fictional Renamed", lead: "p2", colour: "teal" } },
        seen,
        { fields: { name: "Fictional Team" } },
        { colour: "blue" },
      ),
    ).toEqual({ name: "Fictional Team", colour: "blue" });
  });

  it.each([
    ["person", "managerId", "managerFrom"],
    ["person", "managerFrom", "managerId"],
    ["person", "positionId", "positionFrom"],
    ["person", "isManager", "isManagerFrom"],
    ["person", "stateId", "endDate"],
    ["person", "value:site", "valueFrom:site"],
    ["person", "valueFrom:site", "value:site"],
    ["feature", "startCycle", "startStreamId"],
    ["feature", "targetStreamId", "targetCycle"],
    ["activity", "projectId", "releaseId"],
    ["feature-team", "leadId", "leadFrom"],
  ])(
    "records, for a %s, %s with %s, which goes with it, as it is now",
    (kind, changed, beside) => {
      const from = (submitted?: Record<string, unknown>) =>
        startedFrom(
          {},
          { fields: { ...submitted, [changed]: "new" } },
          submitted && { fields: submitted },
          submitted && { fields: submitted },
          { [changed]: "old", [beside]: "live" },
          togetherIn(kind),
        );

      expect(from()).toMatchObject({ [changed]: "old", [beside]: "live" });
      expect(from({ [beside]: "submitted" })).toMatchObject({
        [beside]: "submitted",
      });
    },
  );

  it("records nothing for a choice left wholly as it was", () => {
    const submitted = {
      fields: { managerId: "m2", managerFrom: "2027-01-04" },
    };

    expect(
      startedFrom(
        {},
        submitted,
        submitted,
        submitted,
        {},
        togetherIn("person"),
      ),
    ).toEqual({});
  });

  it("keeps a field's first value, and starts a missing one from nothing", () => {
    expect(
      startedFrom(
        { name: "Fictional First" },
        { fields: { name: "Fictional Renamed", size: "L" } },
        undefined,
        undefined,
        undefined,
      ),
    ).toEqual({ name: "Fictional First", size: null });
  });
});

describe("a record as a read shows it", () => {
  const added: Draft = { ...waiting, action: "created" };
  const takingBack: Draft = {
    action: "changed",
    fields: {},
    state: "waiting",
    reason: null,
    sequence: 2,
    unpublished: true,
    shared: added,
  };

  it("is, under the viewer's discard of a waiting addition, as that addition makes it", () => {
    expect(shownDrafted(undefined, takingBack)).toEqual(added.fields);
  });

  it("is as it is live under a draft removing it, and nothing under a change with nothing live", () => {
    const live = { name: "Fictional Live" };
    expect(shownDrafted(live, { ...waiting, action: "deleted" })).toBe(live);
    expect(shownDrafted(undefined, waiting)).toBeUndefined();
  });
});
