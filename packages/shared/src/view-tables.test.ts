// SPDX-License-Identifier: Apache-2.0

// Tests for each view table's choices, Features' and the Org chart's among them: the parameters its
// page keeps in a view, which a request must fit as a whole; and for who shares each table's views.

import { describe, expect, it } from "vitest";
import { permissionSchema } from "./access.ts";
import {
  sharesViews,
  viewChoicesOf,
  isPrivateTable,
  privatePageOfTable,
  privateViewTable,
  viewTableSchema,
  fixedViewTableSchema,
} from "./view-tables.ts";

const stream = "6f1d6a52-0c1e-4a51-9b0f-1d2c3e4f5a6b";
const lead = "1b2c3d4e-5f60-4a71-8b92-a3b4c5d6e7f8";

describe("Features' choices", () => {
  const fits = (choices: object) =>
    viewChoicesOf("features").safeParse(choices).success;

  it("accepts the Board's stream, the card parts hidden and the customer filtered to", () => {
    expect(fits({ stream, hide: ["status", "size"], customer: lead })).toBe(
      true,
    );
    expect(fits({})).toBe(true);
  });

  it("accepts showing done and cancelled features on the Board", () => {
    expect(fits({ finished: "shown" })).toBe(true);
  });

  it("accepts the schedule whose features alone show by months", () => {
    expect(fits({ schedule: stream, hide: ["status"] })).toBe(true);
  });

  it.each([
    [
      "the table or the board, which the two share a view across",
      { mode: "board" },
    ],
    ["a stream that isn't an identifier", { stream: "Platform" }],
    ["a schedule that isn't an identifier", { schedule: "Platform" }],
    [
      "done and cancelled features shown other than as shown",
      { finished: true },
    ],
    [
      "a schedule's cycles and months of a schedule at once",
      { stream, schedule: stream },
    ],
    ["a customer that isn't an identifier", { customer: "Bluefin" }],
    ["several customers", { customer: [lead, stream] }],
    ["a card part it doesn't have", { hide: ["colour"] }],
    ["a card part twice", { hide: ["status", "status"] }],
    ["a choice it doesn't keep", { from: "2026-01-01" }],
  ])("refuses %s", (_, choices) => {
    expect(fits(choices)).toBe(false);
  });
});

describe("the Org chart's choices", () => {
  const fits = (choices: object) =>
    viewChoicesOf("org-chart").safeParse(choices).success;

  it("accepts feature teams, people who have left, the levels shown and the team shown alone", () => {
    expect(
      fits({ teams: "feature", departed: "shown", levels: "3", team: lead }),
    ).toBe(true);
    expect(fits({ departed: "hidden" })).toBe(false);
    expect(fits({ levels: "all" })).toBe(true);
    expect(fits({ levels: "999" })).toBe(true);
    expect(fits({})).toBe(true);
  });

  it.each([
    ["reporting teams, which is what it starts with", { teams: "reporting" }],
    ["no levels", { levels: "0" }],
    ["levels that aren't a count", { levels: "two" }],
    ["levels written with a leading zero", { levels: "03" }],
    ["more levels than any chart has", { levels: "1000" }],
    ["levels as a number", { levels: 3 }],
    ["a team by its manager's Employee ID", { team: "E-1042" }],
    ["the day, which a view doesn't keep", { day: "2026-12-01" }],
  ])("refuses %s", (_, choices) => {
    expect(fits(choices)).toBe(false);
  });
});

describe("the Drafts page's choices", () => {
  const fits = (choices: object) =>
    viewChoicesOf("drafts").safeParse(choices).success;

  it.each(["decide", "unpublished", "all"])("keeps the %s tab", (tab) => {
    expect(fits({ tab })).toBe(true);
  });

  it("keeps no tab, for the reader's first", () => {
    expect(fits({})).toBe(true);
  });

  it.each([
    ["a tab the page doesn't have", { tab: "theirs" }],
    ["the tab's old name for one's own changes", { tab: "mine" }],
    ["the old choice of drafts to decide", { decide: "mine" }],
    ["another page's choice", { hide: ["status"] }],
  ])("refuses %s", (_, choices) => {
    expect(fits(choices)).toBe(false);
  });
});

describe("People's choices", () => {
  const fits = (choices: object) =>
    viewChoicesOf("people").safeParse(choices).success;

  it("accepts departed people shown, or nothing chosen", () => {
    expect([fits({ departed: "shown" }), fits({})]).toEqual([true, true]);
  });

  it.each([
    ["departed people set any other way", { departed: "hidden" }],
    ["a choice it doesn't keep", { shipped: "shown" }],
  ])("refuses %s", (_, choices) => {
    expect(fits(choices)).toBe(false);
  });
});

describe("Releases' choices", () => {
  const fits = (choices: object) =>
    viewChoicesOf("releases").safeParse(choices).success;

  it("accepts shipped releases shown, or nothing chosen", () => {
    expect([fits({ shipped: "shown" }), fits({})]).toEqual([true, true]);
  });

  it.each([
    ["shipped releases set any other way", { shipped: "hidden" }],
    ["a choice it doesn't keep", { hide: ["status"] }],
  ])("refuses %s", (_, choices) => {
    expect(fits(choices)).toBe(false);
  });
});

describe("Cycles' choices", () => {
  const fits = (choices: object) =>
    viewChoicesOf("cycles").safeParse(choices).success;

  it("accepts past or later cycles shown, both, or nothing chosen", () => {
    expect([
      fits({ past: "shown" }),
      fits({ later: "shown" }),
      fits({ past: "shown", later: "shown" }),
      fits({}),
    ]).toEqual([true, true, true, true]);
  });

  it.each([
    ["past cycles set any other way", { past: "hidden" }],
    ["later cycles set any other way", { later: "hidden" }],
    ["shipped releases, which only Releases keeps", { shipped: "shown" }],
  ])("refuses %s", (_, choices) => {
    expect(fits(choices)).toBe(false);
  });
});

describe("Allocations' choices", () => {
  const fits = (choices: object) =>
    viewChoicesOf("capacity").safeParse(choices).success;

  it("accepts the rows over kept, those under, those with warnings, several, or nothing chosen", () => {
    expect([
      fits({ over: "shown" }),
      fits({ under: "shown" }),
      fits({ warnings: "shown" }),
      fits({ over: "shown", under: "shown", warnings: "shown" }),
      fits({}),
    ]).toEqual([true, true, true, true, true]);
  });

  it.each([
    ["the rows over set any other way", { over: "hidden" }],
    ["the rows under set any other way", { under: "hidden" }],
    ["the rows with warnings set any other way", { warnings: "hidden" }],
    ["past cycles, which only Cycles keeps", { past: "shown" }],
  ])("refuses %s", (_, choices) => {
    expect(fits(choices)).toBe(false);
  });
});

const keepsChoices = new Set([
  "people",
  "capacity",
  "features",
  "releases",
  "cycles",
  "org-chart",
  "drafts",
]);

describe("the choices of tables whose pages keep none", () => {
  it.each(
    fixedViewTableSchema.options.filter((table) => !keepsChoices.has(table)),
  )("refuses any choice on %s, and accepts none", (table) => {
    const choices = viewChoicesOf(table);
    expect(choices.safeParse({}).success).toBe(true);
    expect(choices.safeParse({ hide: ["status"] }).success).toBe(false);
  });
});

describe("a private page's table", () => {
  const pageId = "20000000-0000-4000-8000-000000000001";
  const table = privateViewTable(pageId);

  it("is named for its page, which it gives back", () => {
    expect(viewTableSchema.safeParse(table).success).toBe(true);
    expect(viewTableSchema.safeParse("private-page").success).toBe(false);
    expect(privatePageOfTable(table)).toBe(pageId);
  });

  it("is named in lower case alone, whichever case its page is given in", () => {
    const lower = "abcdef00-0000-4000-8000-000000000001";
    const upper = lower.toUpperCase();
    expect(privateViewTable(upper)).toBe(privateViewTable(lower));
    expect(viewTableSchema.safeParse(`private-${upper}`).success).toBe(false);
  });

  it("is told apart from Fathom's own tables", () => {
    expect(isPrivateTable(table)).toBe(true);
    expect(isPrivateTable("people")).toBe(false);
  });

  it("keeps no choices, and nobody shares its views", () => {
    expect(viewChoicesOf(table).safeParse({ tab: "all" }).success).toBe(false);
    expect(sharesViews(table, permissionSchema.options)).toBe(false);
  });
});

describe("Sharing views", () => {
  const sharers = {
    people: ["people:edit"],
    "org-chart": ["people:edit"],
    features: ["features:edit"],
    activities: ["features:edit"],
    releases: ["features:edit"],
    projects: ["plan:edit"],
    proposals: ["plan:edit"],
    customers: ["plan:edit"],
    milestones: ["plan:edit"],
    cycles: ["plan:edit", "configuration:edit"],
    "release-streams": ["plan:edit", "configuration:edit"],
    capacity: ["allocations:edit"],
    "feature-assignments": ["feature-teams:edit"],
    lists: ["configuration:edit"],
    drafts: ["configuration:edit"],
    accounts: ["administration:edit"],
    roles: ["administration:edit"],
    "data-classes": ["data:classify"],
  } as const;
  const permissions = [...new Set(Object.values(sharers).flat())];

  it("names a sharer for every table", () => {
    expect(Object.keys(sharers).sort()).toEqual(
      [...fixedViewTableSchema.options].sort(),
    );
  });

  it.each(Object.entries(sharers))(
    "shares %s's views with any of %j, which edit its records, alone",
    (table, own: readonly string[]) => {
      const viewTable = fixedViewTableSchema.parse(table);
      for (const sharer of own) {
        expect(sharesViews(viewTable, [sharer])).toBe(true);
      }
      for (const other of permissions.filter((one) => !own.includes(one))) {
        expect(sharesViews(viewTable, [other])).toBe(false);
      }
    },
  );
});
