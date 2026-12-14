// SPDX-License-Identifier: Apache-2.0

// Tests for the Drafts page's reads as everyone else sees them.

import { describe, expect, it } from "vitest";
import type { DraftReads } from "./draft-entries.ts";
import { readsAsShared } from "./drafts-as-shared.ts";
import { sites } from "./test-drafts-page.tsx";

const nothingRead: DraftReads = {
  people: undefined,
  lists: undefined,
  releases: undefined,
  plan: undefined,
  choices: undefined,
  settings: undefined,
  teams: undefined,
  chartPeople: undefined,
  allocations: undefined,
  approves: [],
  permissions: [],
};

const noColumns = { fields: [], order: [] };
const waiting = {
  action: "changed",
  changed: ["name"],
  live: { name: "Fictional Before" },
  state: "waiting",
  madeBy: "Fictional Editor",
  madeAt: "2026-10-30T15:00:00.000Z",
};
const rejected = { ...waiting, state: "rejected", reason: "Fictional reason" };

describe("the reads as everyone else sees them", () => {
  it("leaves each read holding no private change as it is, its published drafts kept", () => {
    // Given every read, holding waiting and rejected drafts but no private change
    const read = {
      ...nothingRead,
      people: {
        people: [{ id: "p1", name: "Fictional Person", draft: waiting }],
        fields: [{ id: "f1", name: "Fictional Column", draft: rejected }],
        order: [],
      },
      lists: [
        {
          ...sites,
          draft: waiting,
          orderDraft: { ...waiting, changed: [], live: ["c2", "c1"] },
          choices: sites.choices.map((choice) => ({
            ...choice,
            draft: rejected,
          })),
        },
      ],
      releases: {
        streams: [
          {
            id: "s1",
            name: "Fictional Stream",
            draft: waiting,
            patterns: [{ id: "pt1", draft: rejected }],
            releases: [{ id: "r1", name: "Fictional 1", draft: waiting }],
          },
        ],
        releaseColumns: noColumns,
        scheduleColumns: noColumns,
      },
      plan: {
        customers: [{ id: "cu1", draft: waiting }],
        customerColumns: noColumns,
        projects: [
          {
            id: "pr1",
            draft: rejected,
            milestones: [{ id: "m1", draft: waiting }],
          },
        ],
        projectColumns: noColumns,
        milestoneColumns: noColumns,
        proposals: [],
        proposalColumns: noColumns,
        features: [{ id: "fe1", draft: waiting }],
        featureColumns: noColumns,
        activities: [],
        activityColumns: noColumns,
      },
      settings: { hoursPerDay: 7, draft: waiting },
      teams: [{ id: "t1", name: "Fictional Team", draft: rejected }],
      allocations: { allocations: [{ id: "a1", months: [], draft: waiting }] },
    } as unknown as DraftReads;

    // When they are read as everyone else sees them
    const shared = readsAsShared(read);

    // Then each is as read
    expect(shared).toEqual(read);
  });

  it("reads none of what wasn't read", () => {
    expect(readsAsShared(nothingRead)).toEqual(nothingRead);
  });
});
