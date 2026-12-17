// SPDX-License-Identifier: Apache-2.0

// Unit tests for whom a rejected or discarded draft goes back to: each of its makers, with the
// fields they last changed, or whoever added or removed it, but for a discard's own maker, and for
// nobody where the discarder made no part of it.

import { describe, expect, it } from "vitest";
import { togetherIn } from "./together.ts";
import { maker, privateChange, published } from "./test-private-changes.ts";
import {
  changesOfPart,
  givenBackTo,
  othersPartsOf,
  withGivenBack,
} from "./rejected-drafts.ts";

describe("a rejected draft given back", () => {
  it("gives each maker the fields they last changed", () => {
    const draft = published({ site: "porto", name: "Kai", level: "L4" });
    expect(
      givenBackTo(
        draft,
        maker(
          [
            ["site", "ben"],
            ["name", "ana"],
            ["level", "ben"],
          ],
          ["ana", "ben"],
        ),
      ),
    ).toEqual(
      new Map([
        ["ben", { site: "porto", level: "L4" }],
        ["ana", { name: "Kai" }],
      ]),
    );
  });

  it("gives fields that change together, such as a manager and its day, to whichever of their makers changed one last", () => {
    const draft = published({ managerId: "m2", managerFrom: "2027-01-04" });
    expect(
      givenBackTo(
        draft,
        maker(
          [
            ["managerId", "ana"],
            ["managerFrom", "ben"],
          ],
          ["ana", "ben"],
        ),
        () => true,
        togetherIn("person"),
      ),
    ).toEqual(
      new Map([["ben", { managerId: "m2", managerFrom: "2027-01-04" }]]),
    );
  });

  it("gives each field to its own maker where no fields of the kind change together", () => {
    const draft = published({ managerId: "m2", managerFrom: "2027-01-04" });
    expect(
      givenBackTo(
        draft,
        maker(
          [
            ["managerId", "ana"],
            ["managerFrom", "ben"],
          ],
          ["ana", "ben"],
        ),
      ),
    ).toEqual(
      new Map([
        ["ana", { managerId: "m2" }],
        ["ben", { managerFrom: "2027-01-04" }],
      ]),
    );
  });

  it("passes over makers who can't have it back, such as a deactivated account", () => {
    const draft = published({ site: "porto", name: "Kai" });
    const made = maker(
      [
        ["site", "ben"],
        ["name", "ana"],
      ],
      ["ana", "ben"],
    );
    expect(givenBackTo(draft, made, (userId) => userId !== "ben")).toEqual(
      new Map([["ana", { site: "porto", name: "Kai" }]]),
    );
    expect(givenBackTo(draft, made, () => false)).toEqual(new Map());
    const added = { ...draft, action: "created" as const };
    expect(givenBackTo(added, made, (userId) => userId !== "ana")).toEqual(
      new Map([["ben", draft.fields]]),
    );
  });

  it("gives a field nobody is named for, such as one Fathom set, to whoever changed the draft last", () => {
    const draft = published({ site: "porto", name: "Kai" });
    expect(
      givenBackTo(draft, maker([["site", null]], ["ana", null, "ben"])),
    ).toEqual(new Map([["ben", { site: "porto", name: "Kai" }]]));
  });

  it("gives an addition whole to whoever added it, though another changed it since and again", () => {
    const added = { ...published({ name: "Kai" }), action: "created" as const };
    expect(
      givenBackTo(added, maker([["name", "ana"]], ["ben", "ana"], "ana")),
    ).toEqual(new Map([["ana", { name: "Kai" }]]));
  });

  it("gives an addition Fathom began to whoever changed it last", () => {
    const added = { ...published({ name: "Kai" }), action: "created" as const };
    expect(
      givenBackTo(added, maker([["name", "ana"]], [null, "ana"], null)),
    ).toEqual(new Map([["ana", { name: "Kai" }]]));
  });

  it("gives a removal whole to whoever removed it", () => {
    const removed = { ...published({}), action: "deleted" as const };
    expect(givenBackTo(removed, maker([], ["ana", "ben"]))).toEqual(
      new Map([["ben", {}]]),
    );
  });

  it("gives nothing back where no account made the draft", () => {
    expect(givenBackTo(published({ site: "porto" }), undefined)).toEqual(
      new Map(),
    );
    expect(
      givenBackTo(published({ site: "porto" }), maker([], [null])),
    ).toEqual(new Map());
  });
});

describe("a discarded draft given back", () => {
  const twoMakers = maker(
    [
      ["site", "ben"],
      ["name", "ana"],
    ],
    ["ana", "ben"],
  );
  const everyone = () => true;

  it("gives each other maker the fields they last changed, and drops the discarder's", () => {
    const draft = published({ site: "porto", name: "Kai" });
    expect(othersPartsOf("ana")("person", draft, twoMakers, everyone)).toEqual(
      new Map([["ben", { site: "porto" }]]),
    );
  });

  it("drops a field nobody is named for where the discarder changed the draft last", () => {
    const draft = published({ site: "porto", name: "Kai", level: "L4" });
    expect(othersPartsOf("ben")("person", draft, twoMakers, everyone)).toEqual(
      new Map([["ana", { name: "Kai" }]]),
    );
  });

  it("gives an addition back to nobody, since its record goes for everyone", () => {
    const draft = { ...published({ name: "Kai" }), action: "created" as const };
    expect(othersPartsOf("ana")("person", draft, twoMakers, everyone)).toEqual(
      new Map(),
    );
  });

  it("gives nothing to a maker who may not have it back", () => {
    const draft = published({ site: "porto", name: "Kai" });
    expect(
      othersPartsOf("ana")(
        "person",
        draft,
        twoMakers,
        (user) => user !== "ben",
      ),
    ).toEqual(new Map());
  });

  it("gives nothing back where the discarder made no part of it", () => {
    const draft = published({ site: "porto", name: "Kai" });
    expect(othersPartsOf("cy")("person", draft, twoMakers, everyone)).toEqual(
      new Map(),
    );
  });

  it("gives every maker their part where told to, though the discarder made no part of it", () => {
    const draft = published({ site: "porto", name: "Kai" });
    expect(
      othersPartsOf("cy", { evenWithNoPart: true })(
        "person",
        draft,
        twoMakers,
        everyone,
      ),
    ).toEqual(
      new Map([
        ["ben", { site: "porto" }],
        ["ana", { name: "Kai" }],
      ]),
    );
  });

  it("gives a removal whole to another maker who removed it, and nothing where the discarder did", () => {
    const removed = { ...published({}), action: "deleted" as const };
    const made = maker([], ["ana", "ben"]);
    expect(othersPartsOf("ana")("person", removed, made, everyone)).toEqual(
      new Map([["ben", {}]]),
    );
    expect(othersPartsOf("ben")("person", removed, made, everyone)).toEqual(
      new Map(),
    );
  });

  it("gives another maker the discarder's value that changes together with one they changed last", () => {
    const draft = published({ managerId: "m2", managerFrom: "2027-01-04" });
    const made = maker(
      [
        ["managerId", "ana"],
        ["managerFrom", "ben"],
      ],
      ["ana", "ben"],
    );
    expect(othersPartsOf("ana")("person", draft, made, everyone)).toEqual(
      new Map([["ben", { managerId: "m2", managerFrom: "2027-01-04" }]]),
    );
  });

  it("gives a field nobody is named for to another maker who changed the draft last", () => {
    const draft = published({ site: "porto", name: "Kai", level: "L4" });
    expect(othersPartsOf("ana")("person", draft, twoMakers, everyone)).toEqual(
      new Map([["ben", { site: "porto", level: "L4" }]]),
    );
  });

  it("gives a deactivated maker's field to another maker still active", () => {
    const draft = published({ site: "porto", name: "Kai", level: "L4" });
    const made = maker(
      [
        ["site", "ben"],
        ["name", "ana"],
        ["level", "cy"],
      ],
      ["ana", "cy", "ben"],
    );
    expect(
      othersPartsOf("ana")("person", draft, made, (user) => user !== "cy"),
    ).toEqual(new Map([["ben", { site: "porto", level: "L4" }]]));
  });
});

describe("the changes a maker's sight of their part is judged by", () => {
  const made = [
    { field: "name", oldValue: "Kai", newValue: "Kim" },
    { field: "site", oldValue: null, newValue: "porto" },
    { field: "name", oldValue: "Kim", newValue: "Kit" },
  ];
  const live = { name: "Kai" };

  it("are the last to each field going back, from its live value, and none to the rest", () => {
    expect(changesOfPart(published({ name: "Kit" }), made, live)).toEqual([
      { field: "name", oldValue: "Kai", newValue: "Kit" },
    ]);
  });

  it("start from nothing where the record isn't live or has no such value", () => {
    for (const none of [undefined, {}]) {
      expect(changesOfPart(published({ name: "Kit" }), made, none)).toEqual([
        { field: "name", oldValue: null, newValue: "Kit" },
      ]);
    }
  });

  it("are all of them where a field going back has none recorded", () => {
    const part = published({ name: "Kit", level: "L4" });
    expect(changesOfPart(part, made, live)).toEqual(made);
  });

  it("are none for a removal, which holds no field", () => {
    expect(changesOfPart(published({}), made, live)).toEqual([]);
  });
});

describe("a maker's own change once fields come back", () => {
  const kept = (
    action: string,
    fields: Record<string, unknown>,
    startedFrom: Record<string, unknown>,
  ) => privateChange(fields, startedFrom, action);

  it("is what comes back when they had none", () => {
    expect(withGivenBack("changed", { name: "Kai" }, undefined)).toEqual({
      action: "changed",
      fields: { name: "Kai" },
    });
  });

  it("keeps their later fields over what comes back", () => {
    expect(
      withGivenBack(
        "changed",
        { name: "Kai", site: "porto" },
        kept("changed", { name: "Kim", site: "lima" }, { name: "Kai" }),
      ),
    ).toEqual({ action: "changed", fields: { name: "Kim", site: "porto" } });
  });

  it("never fills in a value of theirs that is as it is live", () => {
    const theirs = kept(
      "changed",
      { targetCycle: "2027-04-01" },
      { targetStreamId: "core", targetCycle: "2027-01-01" },
    );

    expect(
      withGivenBack("changed", { targetStreamId: "core", name: "Kai" }, theirs),
    ).toEqual({
      action: "changed",
      fields: { name: "Kai", targetCycle: "2027-04-01" },
    });
  });

  it("keeps a change of another action, one to an addition, or one holding its whole draft, as it is", () => {
    const removal = kept("deleted", {}, {});
    expect(withGivenBack("changed", { name: "Kai" }, removal)).toEqual({
      action: "deleted",
      fields: {},
    });
    const addition = kept("created", { name: "Kim" }, { name: "Kai" });
    expect(withGivenBack("created", { name: "Kai" }, addition)).toEqual({
      action: "created",
      fields: { name: "Kim" },
    });
    const whole = kept("changed", { name: "Kim" }, {});
    expect(withGivenBack("changed", { name: "Kai" }, whole)).toEqual({
      action: "changed",
      fields: { name: "Kim" },
    });
  });
});
