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
    const [own, shared] = entriesOf(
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
    expect([shared?.key, shared?.unpublished]).toEqual([
      "shared person p1",
      false,
    ]);
  });

  it("lists only what a private change of a plan record over a waiting draft changes itself", () => {
    const entries = entriesOf(
      reads({ people: [], fields: [], order: [] }, {
        ...noPlanRecords,
        // A live project and its milestone, which list nothing.
        projects: [
          {
            id: "p0000000-0000-4000-8000-000000000001",
            keyNumber: 1,
            name: "Project Live",
            values: {},
            links: {},
            milestones: [
              { id: "m1", name: "Milestone Live", values: {}, links: {} },
            ],
          },
        ],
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
    const [own, shared] = entries;
    expect(entries).toHaveLength(2);
    expect(own?.details.map(phraseText)).toEqual([
      expect.stringContaining("Customer Before"),
    ]);
    expect([shared?.unpublished, shared?.details.map(phraseText)]).toEqual([
      false,
      ["Description filled in: Waiting words"],
    ]);
  });

  // Robin's private change taking back the waiting draft that renames them.
  const takingBack = () =>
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
    } as never);

  it("marks a private change taking back the waiting draft under it, naming what goes", () => {
    const [own] = entriesOf(takingBack());
    expect(own?.takesBack).toBe(true);
    expect(own?.details.map(phraseText)).toEqual([
      "Name from Robin Fictional to Robin Waiting",
    ]);
  });

  it("names nothing a change takes back where everyone else sees no draft", () => {
    const [own] = entriesOf(takingBack(), () =>
      reads({ people: [], fields: [], order: [] }),
    );
    expect(own?.details).toEqual([]);
  });

  describe("a private change over a published draft", () => {
    const list = (draft: object, extra: object = {}) => ({
      id: "l1",
      keyNumber: 1,
      name: "Kind",
      description: "Fictional B",
      visibility: "general",
      retired: false,
      choices: [],
      draft: {
        action: "changed",
        changed: ["description"],
        live: { description: "" },
        state: "waiting",
        madeBy: "Fictional Editor",
        madeAt: "2026-10-30T15:00:00.000Z",
        unpublished: true,
        ...draft,
      },
      ...extra,
    });
    const listed = (lists: object[]) =>
      entriesOf({
        ...reads({ people: [], fields: [], order: [] }),
        lists: lists as never,
      });
    // Fathom's own draft, with no time recorded, so it is listed last.
    const waitingDraft = {
      state: "waiting",
      madeBy: null,
      madeAt: null,
    };
    const shared = {
      action: "changed",
      state: "waiting",
      fields: { description: "Fictional A" },
      changed: ["description"],
    };

    it("lists the published draft too, under its own key, as everyone else sees it", () => {
      const entries = listed([list({ shared })]);

      expect(
        entries.map(({ key, unpublished, details }) => ({
          key,
          unpublished,
          details: details.map(phraseText),
        })),
      ).toEqual([
        {
          key: "list l1",
          unpublished: true,
          details: [expect.stringContaining("Fictional B")],
        },
        {
          key: "shared list l1",
          unpublished: false,
          details: [expect.stringContaining("Fictional A")],
        },
      ]);
    });

    it("lists the published draft of a field the change puts back as it is live", () => {
      // Given a private change taking back the published description
      const entries = listed([
        list(
          { changed: [], live: {}, takesBack: true, shared },
          { description: "Fictional Live" },
        ),
      ]);

      // Then the published draft still changes the description from what it is live
      expect(entries[1]?.details.map(phraseText)).toEqual([
        expect.stringMatching(/Fictional Live.*Fictional A/u),
      ]);
    });

    it("lists only the user's own draft where it stands over none", () => {
      expect(listed([list({})]).map(({ key }) => key)).toEqual(["list l1"]);
    });

    it("puts a list's choices in the published order under the user's own, a choice it lacks last", () => {
      const choice = (id: string, label: string) => ({
        id,
        keyNumber: Number(id.slice(1)),
        label,
        retired: false,
      });
      const entries = listed([
        {
          ...list({}),
          draft: undefined,
          choices: [
            choice("c2", "Second"),
            choice("c3", "Third"),
            choice("c1", "First"),
          ],
          orderDraft: {
            live: ["c1", "c2"],
            state: "waiting",
            madeBy: "Fictional Editor",
            madeAt: "2026-10-30T15:00:00.000Z",
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: ["c1", "c2"],
              changed: [],
            },
          },
        },
      ]);
      expect(
        entries.map(({ action, details }) => [action, details.map(phraseText)]),
      ).toEqual([
        [undefined, [expect.stringMatching(/to Second, Third, First$/u)]],
        [undefined, [expect.stringMatching(/to First, Second, Third$/u)]],
      ]);
    });

    it("names a record a published draft belongs to as everyone else sees it", () => {
      // Given one's private rename of a list, with someone's waiting draft of a choice in it
      const entries = listed([
        {
          ...list(
            {
              changed: ["name"],
              live: { name: "Kind" },
              madeAt: "2026-10-31T15:00:00.000Z",
            },
            { name: "Fictional Mine" },
          ),
          choices: [
            {
              id: "c1",
              keyNumber: 1,
              label: "Fictional Choice",
              retired: false,
              draft: {
                action: "changed",
                changed: ["label"],
                live: { label: "Before" },
                ...waitingDraft,
              },
            },
          ],
        },
      ]);

      // Then the choice's draft names the list as it is live
      expect(
        entries.map(({ name, unpublished }) => [name, unpublished]),
      ).toEqual([
        ["Fictional Mine", true],
        ["Fictional Choice in Kind", false],
      ]);
    });
  });
});
