// SPDX-License-Identifier: Apache-2.0

// Tests for the columns an actor doesn't see, and the refusals that name none of them: removing or
// reclassing a column one follows, a class gap with one as an input, and a loop one would close; and
// approving a column that uses one only drafted.

import { defaultClasses, type Permission, named } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import type { Actor } from "./access.ts";
import {
  refuseBringingBackLoop,
  refuseClassGap,
  refuseRemovingUsed,
  refuseUnapprovedInputs,
} from "./data/calculated-columns.ts";
import { type ColumnsState, hiddenColumns } from "./data/column-state.ts";
import type { Draft, Recorded } from "./data/draft-records.ts";
import { emptyLists } from "./data/list-state.ts";

const ids = {
  raised: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e01",
  chaseBy: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e02",
  appraisal: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e03",
  added: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e04",
  theme: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e05",
  team: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e06",
  page: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e07",
  gone: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4e08",
};

const column = (fields: Recorded): Recorded => ({
  tableName: "people",
  visibility: "general",
  linkedTable: null,
  ...fields,
});

const after = (start: string) => ({
  start: { column: start },
  add: { length: { amount: 2, unit: "wk" } },
});

const draft = (action: Draft["action"], fields: Recorded): Draft => ({
  action,
  fields,
  state: "waiting",
  reason: null,
  sequence: 1,
});

// Raised, General, which Chase by, Confidential, works out from; a Confidential date; a column only
// drafted to be added, Confidential; a Features column; a Record column linking to Feature teams;
// and a private page's column.
const state: ColumnsState = {
  fields: new Map([
    [ids.raised, column({ name: "Raised", type: "date" })],
    [
      ids.chaseBy,
      column({
        name: "Chase by",
        type: "calculated_date",
        visibility: "confidential",
        calculation: after(ids.raised),
      }),
    ],
    [
      ids.appraisal,
      column({ name: "Appraisal", type: "date", visibility: "confidential" }),
    ],
    [ids.theme, column({ tableName: "features", name: "Theme", type: "text" })],
    [
      ids.team,
      column({ name: "Team", type: "record", linkedTable: "feature_teams" }),
    ],
    [ids.page, column({ tableName: "private", name: "Mine", type: "date" })],
  ]),
  fieldDrafts: new Map([
    [
      ids.added,
      draft(
        "created",
        column({ name: "Added", type: "date", visibility: "confidential" }),
      ),
    ],
  ]),
  liveOrder: [],
  lists: emptyLists(),
};

const actor = (permissions: readonly Permission[]): Actor => ({
  user: { id: "6c1d2e3f-4a5b-4c6d-8e7f-0a1b2c3d4eff", name: "", email: "" },
  roleId: null,
  dataClasses: defaultClasses,
  permissions: [...permissions],
});

// One who changes People's columns and sees only their General details.
const general = actor(["people:view", "people:edit"]);
// One who sees every class, Features and Feature teams too.
const everything = actor([
  "people:view",
  "people:edit",
  "personal:view",
  "confidential:view",
  "features:view",
  "feature-teams:view",
]);

const refusal = (refuse: () => void) => {
  try {
    refuse();
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
};

describe("the columns an actor doesn't see", () => {
  it.each([
    ["a General column", ids.raised, false],
    ["a Confidential one", ids.chaseBy, true],
    [
      "one only drafted to be added, of a class it doesn't see",
      ids.added,
      true,
    ],
    ["one on a table it doesn't read", ids.theme, true],
    ["one linking to a table it doesn't see", ids.team, true],
    ["a private page's column of a class it sees", ids.page, false],
    ["one that isn't there", ids.gone, true],
    ["a built-in date, named by its fixed heading", "startDate", false],
  ])("counts %s", (_, id, hidden) => {
    expect(hiddenColumns(state, general).has(id)).toBe(hidden);
  });

  it("counts none hidden from one who sees every class and table", () => {
    expect(
      [ids.raised, ids.chaseBy, ids.added, ids.theme, ids.team].some((id) =>
        hiddenColumns(state, everything).has(id),
      ),
    ).toBe(false);
  });

  it("counts a column whose draft loosens a stricter live class", () => {
    // Given Appraisal, Confidential live, drafted to be General
    const loosened: ColumnsState = {
      ...state,
      fieldDrafts: new Map([
        [ids.appraisal, draft("changed", { visibility: "general" })],
      ]),
    };

    // Then one who sees General details alone doesn't see it
    expect(hiddenColumns(loosened, general).has(ids.appraisal)).toBe(true);
  });
});

describe("a refusal naming no column the actor doesn't see", () => {
  it("names a follower it sees, and words one it doesn't without its name", () => {
    expect(
      refusal(() => {
        refuseRemovingUsed(state, ids.raised, "Raised", {
          hiddenUsers: hiddenColumns(state, everything),
        });
      }),
    ).toBe(
      `${named("Chase by")} uses ${named("Raised")}, so change or remove ${named("Chase by")} first.`,
    );
    expect(
      refusal(() => {
        refuseRemovingUsed(state, ids.raised, "Raised", {
          hiddenUsers: hiddenColumns(state, general),
        });
      }),
    ).toBe(
      `A column this role can't see uses ${named("Raised")}, so ${named("Raised")} can't be removed.`,
    );
  });

  it("refuses moving a column past a follower it doesn't see without naming it", () => {
    // Given Raised moved to Confidential, stricter than a General follower it doesn't see
    const looseFollower: ColumnsState = {
      ...state,
      fields: new Map(state.fields).set(
        ids.chaseBy,
        column({
          name: "Chase by",
          type: "calculated_date",
          calculation: after(ids.raised),
          linkedTable: "feature_teams",
        }),
      ),
    };
    const moved = column({
      name: "Raised",
      type: "date",
      visibility: "confidential",
    });

    // Then it's refused, naming neither the follower nor its class
    expect(
      refusal(() => {
        refuseClassGap(
          looseFollower,
          ids.raised,
          moved,
          defaultClasses,
          hiddenColumns(looseFollower, general),
        );
      }),
    ).toBe(
      `A column this role can't see uses ${named("Raised")}, so ${named("Raised")} can't take that class.`,
    );
  });

  it("refuses a column looser than an input it doesn't see without naming the input", () => {
    const fromAppraisal = column({
      name: "Remind on",
      type: "calculated_date",
      calculation: after(ids.appraisal),
    });
    expect(
      refusal(() => {
        refuseClassGap(
          state,
          ids.gone,
          fromAppraisal,
          defaultClasses,
          hiddenColumns(state, general),
        );
      }),
    ).toBe(
      `${named("Remind on")} uses a column this role can't see, so ${named("Remind on")} needs a stricter class.`,
    );
    expect(
      refusal(() => {
        refuseClassGap(state, ids.gone, fromAppraisal, defaultClasses);
      }),
    ).toBe(
      `${named("Appraisal")} is Confidential, so ${named("Remind on")} needs that class or a stricter one.`,
    );
  });

  it("still names a built-in input and its class", () => {
    const fromStart = column({
      name: "Probation end",
      type: "calculated_date",
      calculation: after("startDate"),
    });
    expect(
      refusal(() => {
        refuseClassGap(
          state,
          ids.gone,
          fromStart,
          defaultClasses,
          hiddenColumns(state, general),
        );
      }),
    ).toBe(
      `${named("Start date")} is Personal, so ${named("Probation end")} needs that class or a stricter one.`,
    );
  });

  it("names no column it doesn't see as closing a loop", () => {
    // Given Chase by drafted to work out from Raised, Raised's settings put back working out from it
    const fromChaseBy = column({
      name: "Raised",
      type: "calculated_date",
      calculation: after(ids.chaseBy),
    });

    // Then the closing column is named to one who sees it, and not to one who doesn't
    expect(
      refusal(() => {
        refuseBringingBackLoop(state, ids.raised, fromChaseBy);
      }),
    ).toBe(
      `${named("Chase by")} uses ${named("Raised")}, so change or discard ${named("Chase by")} first.`,
    );
    expect(
      refusal(() => {
        refuseBringingBackLoop(
          state,
          ids.raised,
          fromChaseBy,
          "discard",
          hiddenColumns(state, general),
        );
      }),
    ).toBe(`${named("Raised")} can't use itself.`);
  });
});

describe("approving a column that uses one only drafted", () => {
  const remindBy = column({
    name: "Remind by",
    type: "calculated_date",
    calculation: after(ids.added),
  });

  it("is refused, naming both, until that column is approved first or with it", () => {
    expect(
      refusal(() => {
        refuseUnapprovedInputs(state, remindBy, []);
      }),
    ).toBe(
      `${named("Remind by")} uses ${named("Added")}, which isn't approved yet. Approve ${named("Added")} first, or both together.`,
    );
    expect(() => {
      refuseUnapprovedInputs(state, remindBy, [ids.added]);
    }).not.toThrow();
  });
});
