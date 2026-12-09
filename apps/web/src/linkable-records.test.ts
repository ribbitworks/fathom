// SPDX-License-Identifier: Apache-2.0

// Tests of which records a Record column offers, and in what order.

import type { FeatureTeam, Person } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  linkableChoices,
  linkableFrom,
  planLinkable,
  tablesLinked,
} from "./linkable-records.ts";
import { choice } from "./lists.ts";
import { pendingId } from "./grid-drafts.ts";
import {
  activity,
  customer,
  feature,
  milestone,
  plan as fixturePlan,
  project,
  proposal,
} from "./test-projects-page.tsx";
import { fictionalRelease, fictionalStream } from "./test-releases.ts";
import { choices } from "./test-support.tsx";

const record = (id: string, name: string, draft?: { action: string }) => ({
  id,
  name,
  ...(draft === undefined ? {} : { draft }),
});

const offer = (one: { id: string; name: string }, retired: boolean) =>
  choice(one.id, one.name, retired);

describe("the records a link column offers", () => {
  it("offers those Fathom holds, A to Z by name", () => {
    expect(
      linkableChoices(
        [record("r2", "Blake"), record("r1", "avery"), record("r3", "Casey")],
        { offer },
      ).map(({ id }) => id),
    ).toEqual(["r1", "r2", "r3"]);
  });

  it("leaves out those drafted to be added or still being added", () => {
    expect(
      linkableChoices(
        [
          record("r1", "Avery"),
          record("r2", "Blake", { action: "created" }),
          record(pendingId(), "Casey"),
        ],
        { offer },
      ).map(({ id }) => id),
    ).toEqual(["r1"]);
  });

  it("no longer offers those drafted to be removed or gone, though they stay where linked", () => {
    expect(
      linkableChoices(
        [
          record("r1", "Avery"),
          record("r2", "Blake", { action: "deleted" }),
          record("r3", "Casey"),
        ],
        { offer, gone: ({ id }) => id === "r3" },
      ).map(({ id, retired }) => [id, retired]),
    ).toEqual([
      ["r1", false],
      ["r2", true],
      ["r3", true],
    ]);
  });
});

const person = (
  id: string,
  name: string,
  more: Partial<Person> = {},
): Person => ({
  id,
  keyNumber: 1,
  preferredName: name,
  employeeId: id,
  values: {},
  links: {},
  ...more,
});

const hire = (id: string, name: string) =>
  person(id, name, { kind: "planned-hire" });

const team = (id: string, name: string): FeatureTeam => ({
  id,
  keyNumber: 1,
  name,
  leadId: null,
  colour: null,
  members: [],
  names: {},
});

const offered = (
  table: Parameters<typeof linkableFrom>[0][number],
  reads: Parameters<typeof linkableFrom>[1],
) =>
  // The table is the one asked for.
  // eslint-disable-next-line security/detect-object-injection
  (linkableFrom([table], reads, "2030-01-01")[table] ?? []).map(
    ({ id, label, retired }) => [id, label, retired],
  );

describe("the records each linked table offers", () => {
  it("names a milestone with its project, ID first", () => {
    const plan = {
      features: [],
      activities: [],
      proposals: [],
      customers: [],
      projects: [
        project({
          milestones: [milestone({ id: "m1", name: "Fictional Pilot" })],
        }),
      ],
    };
    expect(offered("milestones", { plan })).toEqual([
      ["m1", "Fictional Pilot of FP-1 Fictional Project", false],
    ]);
  });

  it("names a release with its schedule, no longer offering a retired schedule's", () => {
    // Given two schedules, one retired
    const streams = [
      fictionalStream({
        id: "s1",
        name: "Fictional Majors",
        releases: [fictionalRelease({ id: "r1", name: "Harbour" })],
      }),
      fictionalStream({
        id: "s2",
        name: "Fictional Old",
        retired: true,
        releases: [fictionalRelease({ id: "r2", name: "Dock" })],
      }),
    ];
    // Then each release is named with its schedule, and the retired one's is no longer offered
    expect(offered("releases", { streams })).toEqual([
      ["r1", "Fictional Majors: Harbour", false],
      ["r2", "Fictional Old: Dock", true],
    ]);
    expect(offered("schedules", { streams })).toEqual([
      ["s1", "Fictional Majors", false],
      ["s2", "Fictional Old", true],
    ]);
  });

  it("offers feature teams by name", () => {
    expect(
      offered("feature_teams", {
        teams: [team("t2", "Search"), team("t1", "Payments")],
      }),
    ).toEqual([
      ["t1", "Payments", false],
      ["t2", "Search", false],
    ]);
  });

  it("offers planned hires, and names a filled one as the person who filled it, no longer offered", () => {
    // Given a planned hire, and another filled by someone shown
    const people = [
      person("p1", "Avery Fictional"),
      hire("h1", "Fictional Designer"),
    ];
    // When the hires are offered
    const hires = offered("planned_hires", {
      people,
      hiresFilled: { h2: "p1", h3: "p-unseen" },
      lists: [],
    });
    // Then the open hire is offered and the filled one names its person, but one filled by someone
    // not shown is left out
    expect(hires).toEqual([
      ["h2", "Avery Fictional", true],
      ["h1", "Fictional Designer", false],
    ]);
  });

  it("offers people, never planned hires, to a People column", () => {
    expect(
      offered("people", {
        people: [
          person("p1", "Avery Fictional"),
          hire("h1", "Fictional Designer"),
        ],
        lists: [],
      }),
    ).toEqual([["p1", "Avery Fictional", false]]);
  });

  it("offers planned hires with none filled", () => {
    expect(
      offered("planned_hires", {
        people: [hire("h1", "Fictional Designer")],
        lists: [],
      }),
    ).toEqual([["h1", "Fictional Designer", false]]);
  });

  it("makes people's choices again for another day", () => {
    // Given someone who has left by the later day
    const people = [person("p1", "Avery Fictional", { endDate: "2030-01-15" })];
    const on = (day: string) =>
      linkableFrom(["people"], { people, lists: [] }, day).people?.map(
        ({ retired }) => retired,
      );
    // Then they're offered on the first day and no longer on the later
    expect(on("2030-01-01")).toEqual([false]);
    expect(on("2030-02-01")).toEqual([true]);
  });

  it.each(["activities", "proposals", "customers", "features"] as const)(
    "offers the plan's %s by name",
    (table) => {
      // Given a plan holding one record of each kind
      const named = { id: "x1", name: "Fictional One" };
      const plan = fixturePlan({
        features: [{ ...feature(named.name, null), id: named.id }],
        activities: [activity(named)],
        projects: [],
        proposals: [proposal(named)],
        customers: [customer(named)],
      });
      // Then the table offers it
      expect(offered(table, { plan })).toEqual([
        ["x1", "Fictional One", false],
      ]);
    },
  );

  it("offers nothing from a read not yet made", () => {
    expect(offered("projects", {})).toEqual([]);
  });

  it("makes a table's choices once for each read of its records", () => {
    const streams = [fictionalStream()];
    expect(
      linkableFrom(["schedules"], { streams }, "2030-01-01").schedules,
    ).toBe(linkableFrom(["schedules"], { streams }, "2030-01-01").schedules);
  });
});

describe("the tables columns link to", () => {
  it("names each once, in a fixed order, leaving out columns that link to none", () => {
    expect(
      tablesLinked([
        { linkedTable: "planned_hires" },
        { linkedTable: null },
        { linkedTable: "people" },
        { linkedTable: "planned_hires" },
      ]),
    ).toEqual(["people", "planned_hires"]);
  });
});

describe("the records the plan's Record columns offer", () => {
  it("takes the plan's own records from its view, and the other tables' from what was read", () => {
    // Given the plan's choices, and releases read for another column
    const releases = [choice("r1", "Fictional Majors: Harbour", false)];
    const linkable = planLinkable({
      ...choices({ projects: [project()] }),
      linked: { releases, projects: [] },
    });
    // Then the view's projects are offered, and the releases read
    expect(linkable.projects?.map(({ label }) => label)).toEqual([
      "FP-1 Fictional Project",
    ]);
    expect(linkable.releases).toBe(releases);
  });

  it("offers the plan's own feature teams over any read apart", () => {
    // Given the plan's choices holding a feature team, and teams read apart too
    const linkable = planLinkable({
      ...choices({}),
      featureTeams: [choice("t1", "Fictional Search", false)],
      linked: { feature_teams: [choice("t2", "Fictional Other", false)] },
    });
    // Then the plan's own is offered
    expect(linkable.feature_teams?.map(({ id }) => id)).toEqual(["t1"]);
  });
});
