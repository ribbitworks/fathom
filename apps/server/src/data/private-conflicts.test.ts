// SPDX-License-Identifier: Apache-2.0

// Unit tests for the check on publishing private changes: which fields someone else changed since a
// change began, which whole records clash, the fields given up, and how each kind of record is
// seen by everyone else.

import { draftKey } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { type Draft } from "./draft-records.ts";
import {
  choiceOf,
  claimedFields,
  conflictSeen,
  fieldConflicts,
  givenUp,
  recordClash,
  type Seen,
  seenByOthers,
  valuesReplaced,
} from "./private-conflicts.ts";
import { type Versions } from "./private-versions.ts";
import {
  leeds,
  lisbon,
  live,
  porto,
  privateChange,
  published,
  removal,
} from "./test-private-changes.ts";

describe("the fields someone else changed since a private change began", () => {
  it("are none while the values it started from are still there", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(fieldConflicts(row, { live, published: undefined })).toEqual([]);
  });

  it("are each field of its own now holding another value, in the published draft", () => {
    // Given Ben's change of Kai's Site from Leeds, and Ana's published change to Porto
    const row = privateChange({ site: lisbon }, { site: leeds });

    // When the change is checked
    const conflicts = fieldConflicts(row, {
      live,
      published: published({ site: porto }),
    });

    // Then the Site is a conflict, with both values
    expect(conflicts).toEqual([
      {
        field: "site",
        was: leeds,
        mine: lisbon,
        theirs: porto,
        state: "waiting",
      },
    ]);
  });

  it("name a value approved since as live", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(
      fieldConflicts(row, {
        live: { ...live, site: porto },
        published: undefined,
      }),
    ).toEqual([
      {
        field: "site",
        was: leeds,
        mine: lisbon,
        theirs: porto,
        state: "live",
      },
    ]);
  });

  it("name a rejected draft's value as rejected", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(
      fieldConflicts(row, {
        live,
        published: published({ site: porto }, "rejected"),
      }).map(({ state }) => state),
    ).toEqual(["rejected"]);
  });

  it("leave out fields not its own, which others may change freely", () => {
    // Given Ben's change of Site, over Ana's published new name
    const row = privateChange(
      { preferredName: "Kai Renamed", site: lisbon },
      { site: leeds },
    );

    expect(
      fieldConflicts(row, {
        live,
        published: published({ preferredName: "Kai Renamed" }),
      }),
    ).toEqual([]);
  });

  it("leave out a field someone else changed to the same value", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(
      fieldConflicts(row, { live, published: published({ site: lisbon }) }),
    ).toEqual([]);
  });

  it("take a missing value as nothing, as a cleared one", () => {
    // Given a change from a Site nobody had, and a live record with none
    const row = privateChange({ site: lisbon }, { site: null });

    expect(
      fieldConflicts(row, {
        live: { preferredName: "Kai Lindqvist" },
        published: undefined,
      }),
    ).toEqual([]);
  });

  it.each([
    ["a missing value", {}],
    ["no value", { site: null }],
  ])("take an empty list as nothing, as %s", (_, liveSite) => {
    // Given a change from an empty Site, as a person's cleared column holds it
    const row = privateChange({ site: lisbon }, { site: [] });

    expect(
      fieldConflicts(row, {
        live: { preferredName: "Kai Lindqvist", ...liveSite },
        published: undefined,
      }),
    ).toEqual([]);
  });

  it("take the user's value as the live one where their change no longer holds the field", () => {
    // Given Ben took a published Site back to live, and Ana changed it again since
    const row = privateChange({}, { site: porto });

    expect(
      fieldConflicts(row, { live, published: published({ site: lisbon }) }),
    ).toEqual([
      {
        field: "site",
        was: porto,
        mine: leeds,
        theirs: lisbon,
        state: "waiting",
      },
    ]);
  });

  it.each([
    ["names no field of its own", privateChange({ site: lisbon }, {})],
    ["removes the record", privateChange({}, { site: leeds }, "deleted")],
  ])("are none for a change that %s, which holds its whole draft", (_, row) => {
    expect(
      fieldConflicts(row, { live, published: published({ site: porto }) }),
    ).toEqual([]);
  });

  it("are none for a change of another action than the published draft's", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });
    const removal = { ...published({}), action: "deleted" } satisfies Draft;

    expect(fieldConflicts(row, { live, published: removal })).toEqual([]);
  });
});

describe("a choice of several fields someone else changed since", () => {
  const was = { managerId: "m1", managerFrom: "2025-01-06" };
  const recorded = { ...live, ...was };
  const row = privateChange({ managerId: "m3" }, was);

  it("is one conflict, with the day beside the manager", () => {
    expect(
      fieldConflicts(row, {
        live: { ...live, managerId: "m2", managerFrom: "2026-06-01" },
        published: undefined,
      }),
    ).toEqual([
      {
        field: "managerId",
        was: "m1",
        mine: "m3",
        theirs: "m2",
        state: "live",
        beside: [
          {
            field: "managerFrom",
            was: "2025-01-06",
            mine: "2026-06-01",
            theirs: "2026-06-01",
          },
        ],
      },
    ]);
  });

  it("is one though each side changed another field of it", () => {
    const conflicts = fieldConflicts(row, {
      live: recorded,
      published: published({ managerFrom: "2026-06-01" }),
    });

    expect(conflicts).toMatchObject([
      { field: "managerId", theirs: "m1", beside: [{ field: "managerFrom" }] },
    ]);
  });

  it("is the published draft's where it holds any of the choice, changed since or not", () => {
    // Given a change over a draft's manager and day, whose day was then put back to the live one
    const over = privateChange(
      { managerId: "m3", managerFrom: "2026-06-01" },
      { managerId: "m2", managerFrom: "2026-06-01" },
    );
    const state = (change: typeof over) =>
      fieldConflicts(change, {
        live: recorded,
        published: { ...published({ managerId: "m2" }), state: "rejected" },
      }).map((conflict) => conflict.state);

    expect(state(over)).toEqual(["rejected"]);
    expect(
      state({
        ...over,
        fields: { managerId: "m2", managerFrom: "2026-07-01" },
      }),
    ).toEqual(["rejected"]);
  });

  it("is none where both sides made the same whole choice", () => {
    const chosen = { managerId: "m2", managerFrom: "2026-06-01" };

    expect(
      fieldConflicts(privateChange(chosen, was), {
        live: recorded,
        published: published(chosen),
      }),
    ).toEqual([]);
  });

  describe("as a role that doesn't see part of it is asked", () => {
    const change = privateChange(
      { stateId: "leave" },
      { stateId: "active", endDate: null },
    );
    const leaving = published({ endDate: "2027-03-31" });
    const [conflict] = fieldConflicts(change, {
      live: { ...live, stateId: "active" },
      published: leaving,
    });
    if (conflict === undefined) throw new Error("No conflict to see");

    it("is nothing where only the part it doesn't see changed, which follows the other side", () => {
      expect(conflictSeen(conflict, new Set(["endDate"]), leaving)).toEqual({
        asked: undefined,
        following: ["endDate"],
        blind: false,
      });
    });

    it("leaves out a part it doesn't see that neither side changed", () => {
      const left = published({ endDate: null });
      const [clash] = fieldConflicts(change, {
        live: { ...live, stateId: "retired" },
        published: left,
      });
      if (clash === undefined) throw new Error("No conflict to see");

      const { asked } = conflictSeen(clash, new Set(["endDate"]), left);
      expect(choiceOf(clash).map(({ field }) => field)).toContain("endDate");
      expect(asked && choiceOf(asked).map(({ field }) => field)).toEqual([
        "stateId",
      ]);
    });

    it("is all of it for a role that sees it all", () => {
      expect(conflictSeen(conflict, new Set(), leaving)).toEqual({
        asked: conflict,
        following: [],
        blind: false,
      });
    });

    it("is blind where the user changed the part it doesn't see too", () => {
      const both = { ...conflict, mine: "2027-01-29" };

      expect(conflictSeen(both, new Set([both.field]), leaving).blind).toBe(
        true,
      );
    });

    it("says nothing of a draft that changes only the part it doesn't see", () => {
      // Given a State live since, with an end date in a draft rejected where it stands
      const rejected = { ...leaving, state: "rejected" as const };
      const [clash] = fieldConflicts(change, {
        live: { ...live, stateId: "retired" },
        published: rejected,
      });
      if (clash === undefined) throw new Error("No conflict to see");

      const { asked } = conflictSeen(clash, new Set(["endDate"]), rejected);
      expect(clash.state).toBe("rejected");
      expect(asked).toMatchObject({ field: "stateId", state: "live" });
      expect(asked).not.toHaveProperty("beside");
    });
  });

  it("claims what its maker changed, and what goes with it only where the role sees it", () => {
    expect(claimedFields(row, recorded, () => true)).toEqual(
      new Set(["managerId", "managerFrom"]),
    );
    expect(claimedFields(row, recorded, () => false)).toEqual(
      new Set(["managerId"]),
    );
  });
});

describe("a private change with fields given up for the values others see", () => {
  const seen: Seen = {
    live,
    published: published({ preferredName: "Kai Renamed", site: porto }),
  };

  it("is unchanged when it gives up none", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(givenUp(row, seen, new Set())).toBe(row);
  });

  it("takes the published draft's value, no longer its own, keeping its other fields", () => {
    // Given Ben's change of Site and Team name, over Ana's published Site and name
    const row = privateChange(
      { preferredName: "Kai Renamed", site: lisbon, teamName: "Fictional" },
      { site: leeds, teamName: null },
    );

    // When he gives up the Site
    const kept = givenUp(row, seen, new Set(["site"]));

    // Then the Site is Ana's, and only his Team name is his own
    expect(kept?.fields).toEqual({
      preferredName: "Kai Renamed",
      site: porto,
      teamName: "Fictional",
    });
    expect(kept?.startedFrom).toEqual({ teamName: null });
  });

  it("leaves a field the published draft doesn't change as it is live", () => {
    const row = privateChange(
      { site: lisbon, teamName: "Fictional" },
      { site: leeds, teamName: null },
    );

    expect(
      givenUp(row, { live, published: undefined }, new Set(["site"]))?.fields,
    ).toEqual({ teamName: "Fictional" });
  });

  it("changes nothing once every field of its own is given up", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(givenUp(row, seen, new Set(["site"]))).toBeUndefined();
  });
});

describe("a clash on a whole record", () => {
  it("is a private change over a removal published since", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(recordClash(row, { live, published: removal })).toEqual({
      removedBy: "theirs",
      state: "waiting",
      fields: [],
    });
  });

  it("is a private take-back of a field over a removal published since", () => {
    // Given Ben took back a published Site for Kai, and Cleo's removal of Kai published since
    const row = privateChange({}, { site: porto });

    expect(recordClash(row, { live, published: removal })).toMatchObject({
      removedBy: "theirs",
    });
  });

  it("is a private discard of an added record someone edited since", () => {
    // Given Ben discarded the draft adding Noor, which Ana then edited and published
    const row = privateChange({}, { name: "Noor" });
    const added = {
      ...published({ name: "Noor Haddad" }),
      action: "created",
    } satisfies Draft;

    expect(
      recordClash(row, { live: undefined, published: added }),
    ).toMatchObject({ removedBy: "mine" });
  });

  it("is none for a private discard of an added record as it started", () => {
    const row = privateChange({}, { name: "Noor" });
    const added = {
      ...published({ name: "Noor" }),
      action: "created",
    } satisfies Draft;

    expect(
      recordClash(row, { live: undefined, published: added }),
    ).toBeUndefined();
  });

  it("is a private removal of a record changed in a draft published since", () => {
    // Given Ben's removal of Kai as live, and Ana's published Site since
    const row = privateChange({}, {}, "deleted");

    expect(
      recordClash(row, { live, published: published({ site: porto }) }),
    ).toEqual({
      removedBy: "mine",
      state: "waiting",
      fields: ["site"],
    });
  });

  it("is a private removal of a record whose value approved since isn't the one it started from", () => {
    const row = privateChange({}, { site: porto }, "deleted");

    expect(recordClash(row, { live, published: undefined })).toEqual({
      removedBy: "mine",
      state: "live",
      fields: ["site"],
    });
  });

  it("is none for a change taking a published removal back", () => {
    const row = privateChange({}, {});

    expect(recordClash(row, { live, published: removal })).toBeUndefined();
  });

  it("is none for a private removal of a record as it started", () => {
    const row = privateChange({}, { site: porto }, "deleted");

    expect(
      recordClash(row, { live, published: published({ site: porto }) }),
    ).toBeUndefined();
  });

  it("is none for a private removal of a record others no longer have", () => {
    const row = privateChange({}, {}, "deleted");

    expect(recordClash(row, { live, published: removal })).toBeUndefined();
  });

  it("is none for a private change over a record as others have it", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });

    expect(
      recordClash(row, { live, published: published({ site: porto }) }),
    ).toBeUndefined();
  });

  const liveSince = (...fields: string[]) => ({
    changes: fields.map((field) => ({
      field,
      tier: "general",
      madeBy: "Dee",
      oldValue: null,
    })),
  });

  it("is a private removal of a record with a field made live since that it never started from", () => {
    const row = privateChange({}, {}, "deleted");

    expect(
      recordClash(row, {
        live,
        published: undefined,
        liveSince: liveSince("site", "site"),
      }),
    ).toEqual({ removedBy: "mine", state: "live", fields: ["site"] });
  });

  it("judges a field it started from by its value, whatever was made live since", () => {
    const row = privateChange({}, { site: leeds }, "deleted");

    expect(
      recordClash(row, {
        live,
        published: undefined,
        liveSince: liveSince("site"),
      }),
    ).toBeUndefined();
  });
});

describe("what keeping the user's side of a clash replaces", () => {
  const kind = "person";

  it("is a field's other value, with the user's own", () => {
    const row = privateChange({ site: lisbon }, { site: leeds });
    const seen = { live, published: published({ site: porto }) };
    const [conflict] = fieldConflicts(row, seen);
    expect(
      conflict && valuesReplaced({ row, kind, conflict }, seen),
    ).toMatchObject([{ mine: lisbon, theirs: porto }]);
  });

  it("is, for the user's removal, each field changed since, with what it held when it began", () => {
    const row = privateChange({}, {}, "deleted");
    const clash = {
      removedBy: "mine" as const,
      state: "live" as const,
      fields: ["site", "desk"],
    };
    const seen = {
      live: { site: porto, desk: "Fictional Desk" },
      published: published({ desk: "Fictional Window" }),
      liveSince: {
        changes: [
          { field: "site", tier: "general", madeBy: "Dee", oldValue: leeds },
          { field: "site", tier: "general", madeBy: "Dee", oldValue: lisbon },
        ],
      },
    };
    expect(valuesReplaced({ row, kind, clash }, seen)).toEqual([
      { mine: leeds, theirs: porto },
      { mine: "Fictional Desk", theirs: "Fictional Window" },
    ]);
  });
});

describe("a change over a published removal", () => {
  const row = {
    ...privateChange({ site: lisbon }, { site: leeds }),
    since: new Date("2026-11-20"),
  };

  it("clashes where the removal was published after the change began", () => {
    expect(
      recordClash(row, {
        live,
        published: removal,
        removedAt: new Date("2026-11-21"),
      }),
    ).toMatchObject({ removedBy: "theirs" });
  });

  it("clashes where the removal was published in the same instant the change began", () => {
    expect(
      recordClash(row, { live, published: removal, removedAt: row.since }),
    ).toMatchObject({ removedBy: "theirs" });
  });

  it("asks nothing where the change was made over a removal already published", () => {
    expect(
      recordClash(row, {
        live,
        published: removal,
        removedAt: new Date("2026-11-19"),
      }),
    ).toBeUndefined();
  });
});

describe("a record as everyone else sees it", () => {
  const madeLive = { changes: [] };
  const draft = published({ name: "Fictional" });
  const record = { name: "Fictional Live" };
  const lists = {
    lists: new Map([["list", record]]),
    listDrafts: new Map([["list", draft]]),
    choices: new Map([
      ["choice", { record: { ...record, listId: "list" }, position: 0 }],
    ]),
    choiceDrafts: new Map([["choice", draft]]),
    orderDrafts: new Map([["list", draft]]),
  };
  const versions = {
    people: {
      live: new Map([["id", record]]),
      theirs: new Map([["id", draft]]),
    },
    hires: {
      live: new Map([["id", record]]),
      theirs: new Map([["id", draft]]),
    },
    teams: {
      live: new Map([["id", record]]),
      theirs: new Map([["id", draft]]),
    },
    theirs: {
      lists,
      columns: {
        fields: new Map([["column", record]]),
        fieldDrafts: new Map([["column", draft]]),
      },
    },
    records: {
      theirs: {
        release: {
          live: new Map([["id", record]]),
          drafts: new Map([["id", draft]]),
        },
      },
    },
    liveSince: new Map([[draftKey("person", "removed"), madeLive]]),
    removedAt: new Map(),
  } as unknown as Versions;
  const seenOf = (recordType: string, recordId: string) =>
    seenByOthers(versions, { ...privateChange({}, {}), recordType, recordId });

  it.each([
    ["person", "id"],
    ["planned-hire", "id"],
    ["feature-team", "id"],
    ["list", "list"],
    ["field", "column"],
    ["release", "id"],
  ])("is a %s as it is live, under its published draft", (kind, id) => {
    expect(seenOf(kind, id)).toEqual({ live: record, published: draft });
  });

  it("is a choice as it is live, under its published draft", () => {
    expect(seenOf("list-item", "choice")).toEqual({
      live: { ...record, listId: "list" },
      published: draft,
    });
  });

  it("is a list's order as its choices stand live, under its published draft", () => {
    expect(seenOf("choice-order", "list")).toEqual({
      live: { order: ["choice"] },
      published: draft,
    });
  });

  it("comes with what was made live since a removal of it began", () => {
    expect(seenOf("person", "removed")).toEqual({
      live: undefined,
      published: undefined,
      liveSince: madeLive,
    });
  });

  it("is nothing for a kind Fathom no longer has", () => {
    expect(seenOf("retired-kind", "id")).toEqual({
      live: undefined,
      published: undefined,
    });
  });
});
