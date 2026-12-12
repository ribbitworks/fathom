// SPDX-License-Identifier: Apache-2.0

// Tests for the Drafts page's entries: what each draft lists as its changes.

import { describe, expect, it } from "vitest";
import { type DraftReads, entriesOf } from "./draft-entries.ts";
import type { PeopleData } from "./people.ts";
import { phraseText } from "./phrase.tsx";
import { noPlanRecords } from "./test-drafts-page.tsx";

const reads = (people: PeopleData, plan?: DraftReads["plan"]): DraftReads => ({
  people,
  lists: [],
  releases: undefined,
  plan,
  choices:
    plan === undefined
      ? undefined
      : {
          owners: [],
          statuses: [],
          featureStatuses: [],
          featureTeams: [],
          priorities: [],
          sizes: [],
          risks: [],
        },
  settings: undefined,
  teams: undefined,
  chartPeople: undefined,
  allocations: undefined,
  approves: [],
  permissions: [],
});

const manager = {
  id: "p9",
  keyNumber: 9,
  preferredName: "Kai Fictional",
  employeeId: "E-p9",
  startDate: null,
  endDate: null,
  values: {},
};

describe("the Drafts page's entries", () => {
  it("lists only what a private change over a waiting draft changes itself", () => {
    const [own] = entriesOf(
      reads({
        people: [
          manager,
          {
            id: "p1",
            keyNumber: 1,
            preferredName: "Robin Mine",
            employeeId: "E-p1",
            startDate: null,
            endDate: null,
            values: {},
            manager: { id: "p9", preferredName: "Kai Fictional" },
            managerFrom: "2026-11-02",
            draft: {
              action: "changed",
              changed: ["preferredName", "managerId", "managerFrom"],
              live: {
                preferredName: "Robin Before",
                managerId: null,
                managerFrom: null,
                values: {},
              },
              state: "waiting",
              madeBy: "Fictional Editor",
              madeAt: "2026-10-30T15:00:00.000Z",
              unpublished: true,
              shared: {
                action: "changed",
                state: "waiting",
                fields: {
                  preferredName: "Robin Before",
                  managerId: "p9",
                  managerFrom: "2026-11-02",
                  values: {},
                },
                changed: ["preferredName", "managerId", "managerFrom"],
              },
            },
          },
        ],
        fields: [],
        order: [],
      } as never),
    );
    expect(own?.details.map(phraseText)).toEqual([
      expect.stringContaining("Robin Before"),
    ]);
  });

  it("lists only what a private change of a plan record over a waiting draft changes itself", () => {
    const [own] = entriesOf(
      reads({ people: [], fields: [], order: [] }, {
        ...noPlanRecords,
        customers: [
          {
            id: "c0000000-0000-4000-8000-000000000001",
            keyNumber: 1,
            name: "Customer Mine",
            description: "Waiting words",
            note: null,
            values: {},
            links: {},
            draft: {
              action: "changed",
              changed: ["name", "description"],
              live: { name: "Customer Before", description: null, values: {} },
              state: "waiting",
              madeBy: "Fictional Editor",
              madeAt: "2026-10-30T15:00:00.000Z",
              unpublished: true,
              shared: {
                action: "changed",
                state: "waiting",
                fields: {
                  name: "Customer Before",
                  description: "Waiting words",
                  values: {},
                },
                changed: ["name", "description"],
              },
            },
          },
        ],
      } as never),
    );
    expect(own?.details.map(phraseText)).toEqual([
      expect.stringContaining("Customer Before"),
    ]);
  });

  it("marks a private change taking back the waiting draft under it", () => {
    const [own] = entriesOf(
      reads({
        people: [
          {
            id: "p1",
            keyNumber: 1,
            preferredName: "Robin Fictional",
            employeeId: "E-p1",
            startDate: null,
            endDate: null,
            values: {},
            draft: {
              action: "changed",
              changed: [],
              live: { values: {} },
              state: "waiting",
              madeBy: "Fictional Editor",
              madeAt: "2026-10-30T15:00:00.000Z",
              unpublished: true,
              takesBack: true,
              shared: {
                action: "changed",
                state: "waiting",
                fields: { preferredName: "Robin Waiting", values: {} },
                changed: ["preferredName"],
              },
            },
          },
        ],
        fields: [],
        order: [],
      } as never),
    );
    expect(own?.takesBack).toBe(true);
    expect(own?.details).toEqual([]);
  });
});
