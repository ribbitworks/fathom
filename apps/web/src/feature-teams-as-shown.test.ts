// SPDX-License-Identifier: Apache-2.0

// Tests for a feature team as each Draft view shows it on a day: its name, its lead and the live
// lead a drafted change takes off it, each with what the draft does to them and from when, and the
// chart's cards for them.

import type { FeatureTeam } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  featureTeamPeople,
  memberCardId,
  teamAsShown,
  teamCardId,
} from "./feature-teams.ts";
import {
  day as chartDay,
  draft,
  everyone,
  team,
} from "./test-feature-teams.ts";

type Show = "both" | "drafts" | "live";
type Draft = NonNullable<FeatureTeam["draft"]>;

const leadDay = "2026-11-01";

// A draft making "lead" the lead in place of "m1", on the lead day.
const newLead = (fields: Partial<Draft> = {}) =>
  team({
    draft: draft({
      changed: ["leadId"],
      live: { leadId: "m1" },
      leadDay,
      ...fields,
    }),
  });

const shown = (one: FeatureTeam, show: Show, day = leadDay) => {
  const asShown = teamAsShown(one, show, day, chartDay);
  return asShown === undefined
    ? undefined
    : {
        name: asShown.team.name,
        drafted: asShown.draft !== undefined,
        part: asShown.part,
        renamed: asShown.renamed,
        lead: asShown.lead,
        replaced: asShown.replaced,
      };
};

const plain = {
  name: "Fictional Harbour",
  drafted: false,
  part: undefined,
  renamed: false,
  lead: { id: "lead", part: undefined, from: undefined },
  replaced: undefined,
};

describe("a feature team as a Draft view shows it", () => {
  it.each<Show>(["both", "drafts", "live"])(
    "is the team itself, unmarked, with no draft, as %s shows it",
    (show) => {
      expect(shown(team(), show)).toEqual(plain);
    },
  );

  it("is the team with no lead, where it has none", () => {
    expect(shown(team({ leadId: null }), "both")?.lead).toBeUndefined();
  });

  describe("with a draft adding it", () => {
    const added = team({ draft: draft({ action: "created" }) });
    const marked = {
      ...plain,
      drafted: true,
      part: "added",
      lead: { id: "lead", part: "added", from: undefined },
    };

    it.each<[Show, object | undefined]>([
      ["both", marked],
      ["drafts", marked],
      ["live", undefined],
    ])("as %s shows it", (show, expected) => {
      expect(shown(added, show)).toEqual(expected);
    });

    it("is none with the drafts applied once rejected", () => {
      const rejected = team({
        draft: draft({ action: "created", state: "rejected" }),
      });
      expect(shown(rejected, "drafts")).toBeUndefined();
    });
  });

  describe("with a draft removing it", () => {
    const removed = team({ draft: draft({ action: "deleted" }) });
    const marked = {
      ...plain,
      drafted: true,
      part: "removed",
      lead: { id: "lead", part: "removed", from: undefined },
    };

    it.each<Show>(["both", "drafts", "live"])(
      "is marked removed as %s shows it",
      (show) => {
        expect(shown(removed, show)).toEqual(marked);
      },
    );

    it("is unmarked with the drafts applied once rejected", () => {
      const rejected = team({
        draft: draft({ action: "deleted", state: "rejected" }),
      });
      expect(shown(rejected, "drafts")).toEqual(plain);
    });
  });

  describe("with a draft renaming it", () => {
    const renamed = (state: Draft["state"] = "waiting") =>
      team({
        name: "Fictional Pier",
        draft: draft({
          changed: ["name"],
          live: { name: "Fictional Harbour" },
          state,
        }),
      });

    it.each<[Show, string]>([
      ["both", "Fictional Pier"],
      ["drafts", "Fictional Pier"],
      ["live", "Fictional Harbour"],
    ])("is named and marked as %s shows it", (show, name) => {
      expect(shown(renamed(), show)).toEqual({
        ...plain,
        name,
        drafted: true,
        renamed: true,
      });
    });

    it("keeps its live name, unmarked, with the drafts applied once rejected", () => {
      expect(shown(renamed("rejected"), "drafts")).toEqual(plain);
    });
  });

  describe("with a draft changing its lead", () => {
    const added = { id: "lead", part: "added", from: undefined };
    const removed = { id: "m1", part: "removed", from: undefined };

    it("leads with the drafted lead beside the live one it replaces", () => {
      expect(shown(newLead(), "both")).toEqual({
        ...plain,
        drafted: true,
        lead: added,
        replaced: removed,
      });
    });

    it("leads with the drafted lead alone with the drafts applied", () => {
      expect(shown(newLead(), "drafts")).toEqual({
        ...plain,
        drafted: true,
        lead: added,
      });
    });

    it("leads with the live lead, marked as leaving, as it is live", () => {
      expect(shown(newLead(), "live")).toEqual({
        ...plain,
        drafted: true,
        lead: removed,
      });
    });

    it("leads with the live lead, unmarked, with the drafts applied once rejected", () => {
      expect(shown(newLead({ state: "rejected" }), "drafts")).toEqual({
        ...plain,
        lead: { id: "m1", part: undefined, from: undefined },
      });
    });

    it("still marks a rejected change of lead beside live", () => {
      expect(shown(newLead({ state: "rejected" }), "both")).toEqual({
        ...plain,
        drafted: true,
        lead: added,
        replaced: removed,
      });
    });

    it.each([
      ["before", "2026-10-25", "Nov 1, 2026"],
      ["on", leadDay, undefined],
      ["after", "2026-11-08", "Nov 1, 2026"],
    ])(
      "says when the change takes effect, on a day %s it, unless it is the day shown",
      (_, day, from) => {
        const asShown = shown(newLead(), "both", day);
        expect([asShown?.lead?.from, asShown?.replaced?.from]).toEqual([
          from,
          from,
        ]);
      },
    );

    it("marks no day on a lead the draft leaves alone", () => {
      const renamedToo = team({
        name: "Fictional Pier",
        draft: draft({
          changed: ["name"],
          live: { name: "Fictional Harbour" },
          leadDay,
        }),
      });
      expect(shown(renamedToo, "both", "2026-10-25")?.lead?.from).toBe(
        undefined,
      );
    });
  });
});

describe("a drafted change of lead on the chart", () => {
  const changed = (state: "waiting" | "rejected" = "waiting") =>
    team({
      leadId: "m2",
      members: ["m2", "m1"],
      draft: draft({
        changed: ["leadId"],
        live: { leadId: "lead" },
        leadDay: "2026-12-01",
        state,
      }),
    });
  const marks = (one: FeatureTeam, show: "both" | "drafts" | "live") =>
    featureTeamPeople([one], everyone, show, chartDay, chartDay).map(
      ({ id, managerId, teamPart, movedFrom }) => ({
        id,
        managerId,
        part: teamPart?.part,
        from: movedFrom,
      }),
    );

  it("draws the live lead with the drafts applied once the change is rejected", () => {
    expect(marks(changed("rejected"), "drafts")).toEqual([
      {
        id: memberCardId("t1", "lead"),
        managerId: null,
        part: undefined,
        from: undefined,
      },
      {
        id: memberCardId("t1", "m2"),
        managerId: memberCardId("t1", "lead"),
        part: undefined,
        from: undefined,
      },
      {
        id: memberCardId("t1", "m1"),
        managerId: memberCardId("t1", "lead"),
        part: undefined,
        from: undefined,
      },
    ]);
  });

  it("marks the drafted lead added, and the live lead it replaces removed beside live, each from its day", () => {
    expect(marks(changed(), "both")).toEqual([
      {
        id: memberCardId("t1", "m2"),
        managerId: null,
        part: "added",
        from: "Dec 1, 2026",
      },
      {
        id: memberCardId("t1", "lead"),
        managerId: memberCardId("t1", "m2"),
        part: "removed",
        from: "Dec 1, 2026",
      },
      {
        id: memberCardId("t1", "m1"),
        managerId: memberCardId("t1", "m2"),
        part: undefined,
        from: undefined,
      },
    ]);
  });

  it("draws the live lead it replaces once, marked, when still a member", () => {
    const stays = team({
      ...changed(),
      members: ["m2", "lead", "m1"],
    });
    expect(
      marks(stays, "both").filter(({ part }) => part !== undefined),
    ).toEqual([
      {
        id: memberCardId("t1", "m2"),
        managerId: null,
        part: "added",
        from: "Dec 1, 2026",
      },
    ]);
  });

  it("leaves the lead's card unmarked as it is live, the team's name carrying the change", () => {
    expect(marks(changed(), "live")).toEqual([
      {
        id: memberCardId("t1", "lead"),
        managerId: null,
        part: undefined,
        from: undefined,
      },
      {
        id: memberCardId("t1", "m2"),
        managerId: memberCardId("t1", "lead"),
        part: undefined,
        from: undefined,
      },
      {
        id: memberCardId("t1", "m1"),
        managerId: memberCardId("t1", "lead"),
        part: undefined,
        from: undefined,
      },
    ]);
  });

  it("draws the live lead a draft takes away under the team's own card beside live, struck through", () => {
    const leadless = team({
      leadId: null,
      members: ["m1"],
      draft: draft({ changed: ["leadId"], live: { leadId: "lead" } }),
    });
    expect(
      marks(leadless, "both").map(({ id, managerId, part }) => ({
        id,
        managerId,
        part,
      })),
    ).toEqual([
      { id: teamCardId("t1"), managerId: null, part: undefined },
      {
        id: memberCardId("t1", "lead"),
        managerId: teamCardId("t1"),
        part: "removed",
      },
      {
        id: memberCardId("t1", "m1"),
        managerId: teamCardId("t1"),
        part: undefined,
      },
    ]);
  });

  it("marks a team the draft adds on its own card while it has no lead", () => {
    const [card] = featureTeamPeople(
      [team({ leadId: null, draft: draft({ action: "created" }) })],
      everyone,
      "both",
      chartDay,
      chartDay,
    );
    expect([card?.teamCard, card?.teamPart?.part]).toEqual([true, "added"]);
  });

  it("gives the team's name Live's mark of a change of lead or a removal, under Live only alone", () => {
    const removed = team({ draft: draft({ action: "deleted" }) });
    const renamed = team({
      draft: draft({ changed: ["name"], live: { name: "Fictional Port" } }),
    });
    const teamDraftOf = (one: FeatureTeam, show: Show) =>
      featureTeamPeople([one], everyone, show, chartDay, chartDay)[0]
        ?.teamDraft;

    expect([
      teamDraftOf(changed(), "live"),
      teamDraftOf(removed, "live"),
    ]).toEqual([changed().draft, removed.draft]);
    expect([
      teamDraftOf(changed(), "both"),
      teamDraftOf(removed, "drafts"),
      teamDraftOf(renamed, "live"),
    ]).toEqual([undefined, undefined, undefined]);
  });
});
