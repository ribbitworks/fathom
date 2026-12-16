// SPDX-License-Identifier: Apache-2.0

// Unit tests for what Capacity calls the project or release an activity belongs to, and where it
// places work, in each Draft view.

import type { Show } from "@fathom/shared";
import { expect, it } from "vitest";
import { namedIn } from "./allocation-rows.ts";

const ownerIn = (show: Show, owners?: { live: string; applied: string }) =>
  namedIn(
    {
      allocations: [],
      features: [],
      activities: [
        {
          id: "activity",
          name: "Fictional Activity",
          meaning: null,
          colour: null,
          owner: "Fictional Renamed",
          ...(owners === undefined ? {} : { owners }),
        },
      ],
    },
    show,
  ).activities[0]?.owner;

const rejected = { live: "Fictional Live", applied: "Fictional Live" };
const waiting = { live: "Fictional Live", applied: "Fictional Renamed" };

it.each([
  ["both", waiting, "Fictional Renamed"],
  ["live", waiting, "Fictional Live"],
  ["drafts", waiting, "Fictional Renamed"],
  ["drafts", rejected, "Fictional Live"],
  ["live", undefined, "Fictional Renamed"],
] as const)("names an activity's owner in %s", (show, owners, owner) => {
  expect(ownerIn(show, owners)).toBe(owner);
});

const placedIn = (show: Show) =>
  namedIn(
    {
      allocations: [],
      features: [
        {
          id: "feature",
          name: "Fictional Feature",
          meaning: null,
          colour: "teal",
          teamId: "t-drafted",
          projectIds: ["drafted"],
          target: { streamId: "stream", startsOn: "2027-04-01" },
          places: {
            live: {
              colour: "grape",
              teamId: "t-live",
              projectIds: [],
              target: null,
            },
            applied: {
              colour: "teal",
              teamId: "t-drafted",
              projectIds: ["drafted"],
              target: { streamId: "stream", startsOn: "2027-04-01" },
            },
          },
        },
      ],
      activities: [],
    },
    show,
  ).features[0];

it.each([
  ["both", ["drafted"], "2027-04-01"],
  ["live", [], undefined],
  ["drafts", ["drafted"], "2027-04-01"],
] as const)("places a feature in %s", (show, projectIds, startsOn) => {
  const placed = placedIn(show);
  expect([placed?.projectIds, placed?.target?.startsOn]).toEqual([
    projectIds,
    startsOn,
  ]);
  expect(placed).not.toHaveProperty("places");
});

it.each([
  ["both", "t-drafted", "teal"],
  ["live", "t-live", "grape"],
  ["drafts", "t-drafted", "teal"],
] as const)("puts a feature on its team in %s", (show, teamId, colour) => {
  expect(placedIn(show)).toMatchObject({ teamId, colour });
});

it.each([
  ["both", "Fictional Renamed"],
  ["live", "Fictional Live"],
  ["drafts", "Fictional Renamed"],
] as const)("names a project in %s", (show, name) => {
  const [project] =
    namedIn(
      {
        allocations: [],
        features: [],
        activities: [],
        projects: [
          {
            id: "project",
            name: "Fictional Renamed",
            externalId: null,
            names: {
              live: { name: "Fictional Live", externalId: null },
              applied: { name: "Fictional Renamed", externalId: null },
            },
          },
        ],
      },
      show,
    ).projects ?? [];
  expect(project).toEqual({ id: "project", name, externalId: null });
});
