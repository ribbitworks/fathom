// SPDX-License-Identifier: Apache-2.0

// Tests for telling the maker's own private change from the submitted draft a discard takes away,
// what undoing it puts back as which, and what the history shows of it.

import { describe, expect, it } from "vitest";
import {
  daysHidden,
  type DiscardChange,
  discardRecordKey,
  publishedUnder,
  rejectionsTaken,
  shownInHistory,
  undoneParts,
  withOwnMarked,
  withSetBack,
} from "./discard-parts.ts";

const person = { recordType: "person", recordId: "person-1" };
const made = (
  field: string,
  oldValue: unknown,
  action: DiscardChange["action"] = "changed",
  recordId = person.recordId,
  newValue: unknown = null,
): DiscardChange => ({
  recordType: "person",
  recordId,
  action,
  field,
  oldValue,
  newValue,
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

  it("keep no submitted value the discard leaves waiting", () => {
    const own = ownChange("changed", { preferredName: "Ada" });
    const back = made("preferredName", "Grace", "changed", "person-1", "Ada");
    expect(withOwnMarked([back], own, renamed)).toEqual([
      { ...back, takesBackOwn: true },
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

  it("keep no submitted value where the discard leaves it", () => {
    const own = ownChange("changed", { preferredName: "Ada" });
    const left = { ...made("preferredName", "Grace"), newValue: "Ada" };

    expect(withOwnMarked([left], own, renamed)).toEqual([
      { ...left, takesBackOwn: true },
    ]);
  });

  describe("to a team's lead", () => {
    const team = { recordType: "feature-team", recordId: "team-1" };
    const lead = {
      ...team,
      action: "changed" as const,
      field: "leadId",
      newValue: "person-ana",
    };
    const later = { "person-dee": "2099-02-01" };
    const own = [
      { ...team, action: "changed", startedFrom: { leadId: "person-dee" } },
    ];
    const under = (fields: Record<string, unknown>) =>
      new Map([
        [discardRecordKey(team), { action: "changed" as const, fields }],
      ]);

    describe("add the day the maker's change took away", () => {
      const change = {
        ...lead,
        tier: "general" as const,
        oldValue: "person-ben",
      };
      const tierOf = (field: string) =>
        field === "leadFrom" ? ("personal" as const) : ("general" as const);
      const daysAdded = (
        rows: (typeof change)[],
        fields: Record<string, unknown>,
        startedFrom: Record<string, unknown> = fields,
      ) =>
        daysHidden(
          rows,
          [{ ...team, action: "changed", startedFrom }],
          under(fields),
          tierOf,
        );

      it.each([
        ["a person's", "leadFrom", "personal"],
        ["a planned hire's", "hireLeadFrom", "general"],
      ])(
        "for %s, in its class, as theirs and as the submitted draft's",
        (_, field, tier) => {
          const row = { ...change, field, tier, peopleDays: null };

          expect(daysAdded([change], { [field]: later })).toEqual([
            { ...row, oldValue: null, newValue: later, takesBackOwn: true },
            { ...row, oldValue: later, newValue: null, takesBackOwn: false },
          ]);
        },
      );

      it("only where the draft gives one, theirs took it away, and the discard says nothing of it", () => {
        const day = { ...change, field: "leadFrom" };
        const rename = { name: "Fictional Team" };

        expect(daysAdded([change], { leadFrom: null })).toEqual([]);
        expect(daysAdded([change], { leadFrom: later }, rename)).toEqual([]);
        expect(daysAdded([change, day], { leadFrom: later })).toEqual([]);
        expect(daysAdded([], { leadFrom: later })).toEqual([]);
        expect(daysHidden([change], own, new Map(), tierOf)).toEqual([]);
      });

      it("beside the submitted lead too, where theirs only moved that lead to today", () => {
        const moved = { ...lead, oldValue: "person-dee" };

        expect(
          withOwnMarked(
            [moved],
            [{ ...team, action: "changed", startedFrom: { leadFrom: later } }],
            under({ leadId: "person-dee", leadFrom: later }),
          ),
        ).toEqual([{ ...moved, peopleDays: { old: later, new: {} } }]);
      });
    });

    it.each([
      [
        "the submitted later lead's, where the maker's had none",
        undefined,
        { leadId: "person-dee", leadFrom: later },
        { old: later, new: {} },
      ],
      [
        "the submitted later lead's in place of the maker's",
        {
          old: { "person-ben": "2099-03-01" },
          new: {},
          leadUntil: "person-ana",
        },
        { leadId: "person-dee", leadFrom: later },
        { old: later, new: {}, leadUntil: "person-ana" },
      ],
      [
        "none, where the submitted lead leads from today",
        {
          old: { "person-ben": "2099-03-01" },
          new: {},
          leadUntil: "person-ana",
        },
        { leadId: "person-dee" },
        null,
      ],
    ])(
      "keep beside the submitted lead the days of %s",
      (_, peopleDays, fields, kept) => {
        const [, submitted] = withOwnMarked(
          [
            {
              ...lead,
              oldValue: "person-ben",
              ...(peopleDays === undefined ? {} : { peopleDays }),
            },
          ],
          own,
          under(fields),
        );

        expect(submitted).toEqual({
          ...lead,
          oldValue: "person-dee",
          peopleDays: kept,
        });
      },
    );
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
    oldValue: unknown = "Ada",
  ) => ({
    recordType: "person",
    recordId,
    action,
    field,
    oldValue,
    newValue: "Grace",
    takesBackOwn,
  });

  it("puts back a value the maker had set back, from the submitted one put back", () => {
    const name = row("preferredName", false, "changed");
    const own = row("preferredName", true, "changed", "person-1", "Grace");
    const other = row("startDate", false, "changed");
    expect(undoneParts([own, other, name])).toEqual({
      submitted: [other, name],
      own: [{ ...own, newValue: "Ada" }],
    });
  });

  it("puts back a value the maker's change kept as it was, with nothing submitted under it", () => {
    const own = row("leadId", true, "changed", "team-1", "Grace");
    expect(undoneParts([row("name", false, "changed", "team-1"), own])).toEqual(
      {
        submitted: [row("name", false, "changed", "team-1")],
        own: [{ ...own }],
      },
    );
  });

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

describe("the rejections a discard records", () => {
  const taking = (field: string, tier: string, takesBackOwn = true) => ({
    ...made(field, "Ada"),
    tier,
    takesBackOwn,
  });
  const rejected = (reason: string | null) => [
    { ...person, action: "changed", startedFrom: {}, reason },
  ];

  it("keep the reason of a rejected change it takes back, as its most sensitive change", () => {
    expect(
      rejectionsTaken(
        [taking("preferredName", "general"), taking("startDate", "personal")],
        rejected("Fictional reason"),
      ),
    ).toEqual([
      {
        ...taking("preferredName", "personal"),
        field: "rejected",
        oldValue: "Fictional reason",
        newValue: null,
        peopleDays: null,
      },
    ]);
  });

  it("keep none for a change never rejected, one it leaves, or one whose rejection it records", () => {
    const name = taking("preferredName", "general");
    expect([
      rejectionsTaken([name], rejected(null)),
      rejectionsTaken(
        [taking("preferredName", "general", false)],
        rejected("Fictional reason"),
      ),
      rejectionsTaken(
        [name, { ...name, field: "rejected", takesBackOwn: false }],
        rejected("Fictional reason"),
      ),
    ]).toEqual([[], [], []]);
  });
});

describe("the values a discard takes back that a private change had set back", () => {
  const live = { name: "Live", code: "L1", note: "Kept" };
  // The kind's own rule: a change for each field that differs from what the discard leaves.
  const changesFrom = (from: Record<string, unknown> | undefined) =>
    Object.entries(from ?? {}).flatMap(([field, value]) =>
      value === live[field as keyof typeof live]
        ? []
        : [
            {
              field,
              oldValue: value,
              newValue: live[field as keyof typeof live],
            },
          ],
    );

  it("adds a change from the live value for each published value set back, beside the rest", () => {
    const published = { ...live, name: "Published", code: "P1" };
    const shown = { ...live, code: "Mine" };

    expect(withSetBack(changesFrom, shown, published)).toEqual([
      { field: "code", oldValue: "Mine", newValue: "L1" },
      { field: "name", oldValue: "Live", newValue: "Live" },
    ]);
  });

  it("adds none with no published draft beneath, or no version shown", () => {
    const shown = { ...live, code: "Mine" };

    expect([
      withSetBack(changesFrom, shown, undefined),
      withSetBack(changesFrom, undefined, live),
    ]).toEqual([[{ field: "code", oldValue: "Mine", newValue: "L1" }], []]);
  });

  it("reads the published draft beneath a private change, and none beneath any other", () => {
    const shared = {
      action: "changed" as const,
      fields: { name: "Published" },
      state: "waiting" as const,
      reason: null,
      sequence: 1,
    };

    expect([
      publishedUnder(live, { ...shared, unpublished: true, shared }),
      publishedUnder(live, shared),
      publishedUnder(live, undefined),
    ]).toEqual([{ ...live, name: "Published" }, undefined, undefined]);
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
