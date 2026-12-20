// SPDX-License-Identifier: Apache-2.0

// Tests for people's and feature teams' names on Capacity as the Draft view shows them.

import type { FeatureTeams, OrgChart, TeamMonths } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  headedTeams,
  managersRenamed,
  namedAsShown,
  nameRenaming,
  personRenames,
  type Renamed,
} from "./capacity-names.ts";

const chart: OrgChart = { people: [], drafted: [] };

const teamMonths: TeamMonths = {
  months: ["2027-03"],
  teams: [],
  people: [
    {
      id: "p-casey",
      preferredName: "Casey Fictional",
      manager: null,
      teams: {},
      rename: {
        name: "Casey Drafted",
        draft: {
          action: "changed",
          changed: ["name"],
          live: { name: "Casey Fictional" },
          state: "waiting",
          unpublished: true,
        },
      },
    },
    {
      id: "p-avery",
      preferredName: "Avery Fictional",
      manager: { id: "p-casey", name: "Casey Fictional" },
      teams: {},
    },
  ],
};

const renames = personRenames(teamMonths);

describe("people named as the Draft view shows them", () => {
  it("names a manager as drafted for a reader not sent each month's managers", () => {
    const named = namedAsShown({ teamMonths, chart }, renames, "drafts");
    expect(named.teamMonths.people[1]).toEqual({
      ...teamMonths.people[1],
      manager: { id: "p-casey", name: "Casey Drafted" },
    });
  });

  it("names each month's manager as drafted for a reader who groups by manager", () => {
    const byMonth: TeamMonths = {
      ...teamMonths,
      people: teamMonths.people.map((person) =>
        person.id === "p-avery"
          ? { ...person, managers: { "2027-03": person.manager } }
          : person,
      ),
    };
    const named = namedAsShown(
      { teamMonths: byMonth, chart },
      renames,
      "drafts",
    );
    expect(named.teamMonths.people[1]?.managers).toEqual({
      "2027-03": { id: "p-casey", name: "Casey Drafted" },
    });
  });

  it("marks a name only where the draft changes it", () => {
    const casey = renames.get("p-casey") as Renamed;
    expect(nameRenaming(casey)?.was).toBe("Casey Fictional");
    expect(
      nameRenaming({ ...casey, draft: { ...casey.draft, changed: [] } }),
    ).toBeUndefined();
  });

  it("gives a renamed manager the draft renaming them, and others none", () => {
    expect(
      managersRenamed(
        [
          { id: "p-casey", name: "Casey Drafted" },
          { id: "p-blair", name: "Blair Fictional" },
        ],
        renames,
      ).map(({ draft }) => draft?.live),
    ).toEqual([{ name: "Casey Fictional" }, undefined]);
  });
});

describe("feature teams headed as the Draft view shows them", () => {
  const live = { id: "t-mobile", name: "Mobile apps", colour: null };
  const added: FeatureTeams = {
    teams: [
      {
        ...live,
        keyNumber: 1,
        leadId: null,
        members: [],
        names: {},
        draft: {
          action: "created",
          changed: ["name"],
          live: {},
          state: "rejected",
          madeBy: "Fictional Editor",
          madeAt: null,
        },
      },
    ],
  };

  it("keeps a team the view takes away under its live name", () => {
    expect(
      headedTeams([live], added, {
        show: "live",
        day: "2027-03-01",
        now: "2027-03-01",
      }),
    ).toEqual([live]);
  });

  it("keeps a team Feature teams don't list as the months name it", () => {
    expect(
      headedTeams(
        [live],
        { teams: [] },
        {
          show: "both",
          day: "2027-03-01",
          now: "2027-03-01",
        },
      ),
    ).toEqual([live]);
  });
});
