// SPDX-License-Identifier: Apache-2.0

// Tests for the Drafts page's entries: what each draft lists as its changes.

import { describe, expect, it } from "vitest";
import { type DraftReads, entriesOf } from "./draft-entries.ts";
import type { PeopleData } from "./people.ts";
import { phraseText } from "./phrase.tsx";
import { noPlanRecords } from "./test-drafts-page.tsx";
import { fictionalRelease, fictionalStream } from "./test-releases.ts";
import {
  fictionalFeature,
  noPlanColumns,
  numberColumnDraft,
} from "./test-support.tsx";

const now = "2026-06-15";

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
      now,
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
      now,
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

  it("marks a private change setting the waiting draft under it back, naming each value as it goes back", () => {
    const [own] = entriesOf(takingBack(), now);
    expect(own?.takesBack).toBe(true);
    expect(own?.setsBack).toBe(true);
    expect(own?.details.map(phraseText)).toEqual([
      "Name from Robin Waiting to Robin Fictional",
    ]);
  });

  // Robin's own change setting back the waiting draft of their coming manager.
  const settingManagerBack = (live: object, waiting: object) => {
    const [person] = takingBack().people?.people ?? [];
    const shared = {
      action: "changed",
      state: "waiting",
      fields: { preferredName: "Robin Fictional", values: {}, ...waiting },
      changed: ["comingManagerId", "comingFrom"],
    };
    return reads({
      people: [
        manager,
        { ...manager, id: "p8", preferredName: "Ana Fictional" },
        {
          ...person,
          ...live,
          draft: { ...person?.draft, live: { values: {}, ...live }, shared },
        },
      ],
      fields: [],
      order: [],
    } as never);
  };

  it.each([
    [
      "a moved day",
      { id: "p9", preferredName: "Kai Fictional" },
      [
        "Reports to Kai Fictional moved from Mar 1, 2027 to Feb 1, 2027",
        "Reports to Kai Fictional moved from Feb 1, 2027 to Mar 1, 2027",
      ],
    ],
    [
      "a replaced plan",
      { id: "p8", preferredName: "Ana Fictional" },
      [
        "Reports to from Ana Fictional on Mar 1, 2027 to Kai Fictional on Feb 1, 2027",
        "Reports to from Kai Fictional on Feb 1, 2027 to Ana Fictional on Mar 1, 2027",
      ],
    ],
  ])("names %s as it goes back, and as its draft has it", (_, to, lines) => {
    const read = settingManagerBack(
      {
        comingManagerId: "p9",
        comingManager: { id: "p9", preferredName: "Kai Fictional" },
        comingFrom: "2027-02-01",
      },
      { comingManagerId: to.id, comingManager: to, comingFrom: "2027-03-01" },
    );
    expect(
      entriesOf(read, now).map(({ details }) => details.map(phraseText)),
    ).toEqual(lines.map((line) => [line]));
  });

  it("names only its maker, whoever made the draft it sets back", () => {
    const [person] = takingBack().people?.people ?? [];
    const editors = ["Fictional Other", "Fictional Editor"];
    const [own] = entriesOf(
      reads({
        people: [{ ...person, draft: { ...person?.draft, editors } }],
        fields: [],
        order: [],
      } as never),
      now,
    );
    expect(own?.who).toBe("Fictional Editor");
  });

  it("names what goes as its draft has it where a change takes back an addition, but not an empty value", () => {
    const [person] = takingBack().people?.people ?? [];
    const shared = {
      action: "created",
      state: "waiting",
      fields: { startDate: "2027-03-01", endDate: null, values: {} },
      changed: ["startDate", "endDate"],
    };
    const [own] = entriesOf(
      reads({
        people: [{ ...person, draft: { ...person?.draft, shared } }],
        fields: [],
        order: [],
      } as never),
      now,
    );
    expect([own?.takesBack, own?.setsBack]).toEqual([true, undefined]);
    expect(own?.details.map(phraseText)).toEqual(["Start Mar 1, 2027"]);
  });

  it("names nothing a change takes back where everyone else sees no draft", () => {
    const [own] = entriesOf(takingBack(), now, () =>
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
      entriesOf(
        {
          ...reads({ people: [], fields: [], order: [] }),
          lists: lists as never,
        },
        now,
      );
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

describe("an entry adding a record", () => {
  const adding = (changed: string[]) => ({
    action: "created",
    changed,
    live: { values: {} },
    state: "waiting",
    madeBy: "Fictional Editor",
    madeAt: "2026-10-30T15:00:00.000Z",
  });
  const noPeople = { people: [], fields: [], order: [] };
  const detailsOf = (read: DraftReads) =>
    entriesOf(read, now).map(({ details }) => details.map(phraseText));

  it("names a list's class and description, but not its name", () => {
    expect(
      detailsOf({
        ...reads(noPeople),
        lists: [
          {
            id: "l1",
            keyNumber: 1,
            name: "Fictional Kinds",
            description: "Fictional words",
            visibility: "personal",
            retired: false,
            builtIn: null,
            usedBy: [],
            choices: [],
            draft: adding(["name", "description", "visibility", "retired"]),
          },
        ],
      } as never),
    ).toEqual([["Class Personal", "Description Fictional words"]]);
  });

  it("names a choice's description, but not its label, nor an empty one", () => {
    expect(
      detailsOf({
        ...reads(noPeople),
        lists: [
          {
            id: "l1",
            keyNumber: 1,
            name: "Fictional Kinds",
            description: "",
            visibility: "general",
            retired: false,
            builtIn: null,
            usedBy: [],
            choices: [
              {
                id: "c1",
                label: "Fictional North",
                description: "Fictional words",
                retired: false,
                draft: adding(["label", "description", "retired"]),
              },
              {
                id: "c2",
                label: "Fictional South",
                description: "",
                retired: false,
                draft: adding(["label", "description", "retired"]),
              },
            ],
          },
        ],
      } as never),
    ).toEqual([["Description Fictional words"], []]);
  });

  it("names no values of a choice drafted to be removed", () => {
    expect(
      detailsOf({
        ...reads(noPeople),
        lists: [
          {
            id: "l1",
            keyNumber: 1,
            name: "Fictional Kinds",
            description: "",
            visibility: "general",
            retired: false,
            builtIn: null,
            usedBy: [],
            choices: [
              {
                id: "c1",
                label: "Fictional North",
                description: "Fictional words",
                retired: false,
                draft: { ...adding([]), action: "deleted" },
              },
            ],
          },
        ],
      } as never),
    ).toEqual([[]]);
  });

  it("names a customer's and a feature's values, but not their names", () => {
    const read = reads(noPeople, {
      ...noPlanRecords,
      customers: [
        {
          id: "c0000000-0000-4000-8000-000000000001",
          keyNumber: 1,
          name: "Fictional Customer",
          description: "Fictional words",
          note: null,
          values: {},
          links: {},
          draft: adding(["name", "description"]),
        },
        {
          id: "c0000000-0000-4000-8000-000000000002",
          keyNumber: 2,
          name: "Fictional Quiet Customer",
          description: "",
          note: null,
          values: {},
          links: {},
          draft: adding(["name", "description"]),
        },
      ],
      features: [
        fictionalFeature({
          description: "Fictional aim",
          neededBy: "2027-03",
          draft: adding(["name", "description", "neededBy", "statusId"]),
        } as never),
      ],
    } as never);
    const status = {
      id: fictionalFeature().statusId,
      name: "Fictional Planned",
      retired: false,
      meaning: "planned",
    };
    expect(
      detailsOf({
        ...read,
        choices: { ...read.choices, featureStatuses: [status] },
      } as never),
    ).toEqual([
      [
        "Status Fictional Planned",
        "Description Fictional aim",
        "Needed by Mar 2027",
      ],
      ["Description Fictional words"],
      [],
    ]);
  });

  it("names a project's and its milestone's values, but not their names", () => {
    const projectId = "p0000000-0000-4000-8000-000000000001";
    expect(
      detailsOf(
        reads(noPeople, {
          ...noPlanRecords,
          projects: [
            {
              id: projectId,
              keyNumber: 1,
              name: "Fictional Project",
              externalId: "FP-1",
              ownerId: null,
              customerIds: [],
              proposalIds: [],
              featureIds: [],
              values: {},
              links: {},
              dates: { start: null, end: null },
              draft: adding(["name", "externalId"]),
              milestones: [
                {
                  id: "m1",
                  keyNumber: 1,
                  projectId,
                  name: "Fictional Kickoff",
                  date: "2027-02-01",
                  customerDelivery: true,
                  values: {},
                  links: {},
                  draft: adding([
                    "projectId",
                    "name",
                    "date",
                    "customerDelivery",
                  ]),
                },
                {
                  id: "m2",
                  keyNumber: 2,
                  projectId,
                  name: "Fictional Review",
                  date: "2027-04-01",
                  customerDelivery: false,
                  values: {},
                  links: {},
                  draft: adding([
                    "projectId",
                    "name",
                    "date",
                    "customerDelivery",
                  ]),
                },
              ],
            },
          ],
        } as never),
      ),
    ).toEqual([
      ["Project ID FP-1"],
      [
        "Project FP-1 Fictional Project",
        "Due Feb 1, 2027",
        "Customer delivery Yes",
      ],
      ["Project FP-1 Fictional Project", "Due Apr 1, 2027"],
    ]);
  });

  it("names a schedule's and a release's values, but not their names", () => {
    const streams = [
      fictionalStream({
        draft: adding(["name", "endsOn", "retired", "f8"]),
        endsOn: "2027-12-31",
        numbers: { f8: 12 },
        releases: [
          fictionalRelease({
            shipsOn: "2027-03-15",
            colour: "grape",
            draft: adding([
              "name",
              "firstCycle",
              "lastCycle",
              "shipsOn",
              "colour",
            ]),
          } as never),
        ],
      } as never),
    ];
    expect(
      detailsOf({
        ...reads(noPeople),
        releases: {
          streams,
          releaseColumns: noPlanColumns,
          scheduleColumns: {
            ...noPlanColumns,
            fields: [numberColumnDraft("schedules", "f8", "Fictional Budget")],
          },
          canEditStreams: false,
          canEditReleases: false,
        },
      }),
    ).toEqual([
      ["Schedule ends Dec 31, 2027", "Fictional Budget 12"],
      [
        "First cycle 27.1",
        "Last cycle 27.1",
        "Ships on Mar 15, 2027",
        "Colour Grape",
      ],
      [],
    ]);
  });
});
