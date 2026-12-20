// SPDX-License-Identifier: Apache-2.0

// Tests for a draft's details in words: what it does, or each field it changes, with who changed it.

import { describe, expect, it } from "vitest";
import type { Field, Person } from "@fathom/shared";
import {
  configDraftFields,
  draftLines,
  fieldPhrase,
  fieldSetBack,
  personDraftFields,
} from "./draft-details.tsx";
import { formatDay } from "./day-formats.ts";
import type { LinkableRecords } from "./added-columns.ts";
import { choice } from "./lists.ts";
import { phraseText } from "./phrase.tsx";
import { fictionalFile, filesField } from "./test-support.tsx";

const now = "2026-06-15";

const draft = {
  madeBy: "Fictional Editor",
  editors: ["Fictional Editor"],
};

describe("a draft's details", () => {
  it("names who added or removed a record, or changed it when no field is shown", () => {
    expect(
      draftLines({ ...draft, action: "created" }, []).map(phraseText),
    ).toEqual(["Added by Fictional Editor"]);
    expect(
      draftLines({ ...draft, action: "deleted" }, []).map(phraseText),
    ).toEqual(["Removed by Fictional Editor"]);
    expect(
      draftLines({ ...draft, action: "changed", madeBy: null }, []).map(
        phraseText,
      ),
    ).toEqual(["Changed by Fathom"]);
  });

  it("says a private change sets the waiting draft's values back, whose change it is", () => {
    const back = { ...draft, action: "changed" as const, takesBack: true };
    expect(
      [{ setsBack: true }, { shared: { action: "changed" } }, {}].map((more) =>
        draftLines({ ...back, ...more }, []).map(phraseText),
      ),
    ).toEqual([
      ["Set back by Fictional Editor"],
      ["Set back by Fictional Editor"],
      ["Changed by Fictional Editor"],
    ]);
  });

  it("names no one for a draft the server doesn't have yet", () => {
    const saving = { ...draft, madeBy: null, editors: [], saving: true };
    const lines = (action: "created" | "deleted" | "changed") =>
      draftLines({ ...saving, action }, []).map(phraseText);
    expect([lines("created"), lines("deleted"), lines("changed")]).toEqual([
      ["Added"],
      ["Removed"],
      ["Changed"],
    ]);
    expect(
      draftLines(
        { ...saving, action: "changed" },
        configDraftFields(
          { action: "changed", changed: ["description"], live: {} },
          { description: "" },
        ),
      ).map(phraseText),
    ).toEqual(["Description changed"]);
  });

  it("names the role who last changed a draft acted as, beside their name", () => {
    const madeAs = { ...draft, madeAs: "Feature Lead" };
    expect(
      draftLines({ ...madeAs, action: "created" }, []).map(phraseText),
    ).toEqual(["Added by Fictional Editor as Feature Lead"]);
    expect(
      draftLines({ ...madeAs, action: "deleted" }, []).map(phraseText),
    ).toEqual(["Removed by Fictional Editor as Feature Lead"]);
    expect(
      draftLines(
        { ...madeAs, action: "changed" },
        configDraftFields(
          { action: "changed", changed: ["description"], live: {} },
          { description: "" },
        ),
      ).map(phraseText),
    ).toEqual(["Description changed, by Fictional Editor as Feature Lead"]);
  });

  it("names who changed each field, or who last changed the draft when that is not recorded", () => {
    const changed = configDraftFields(
      { action: "changed", changed: ["label", "description"], live: {} },
      { label: "North", description: "" },
    );
    expect(
      draftLines(
        {
          ...draft,
          action: "changed",
          changedBy: { label: "Second Fictional Editor" },
        },
        changed,
      ).map(phraseText),
    ).toEqual([
      "Name filled in: North, by Second Fictional Editor",
      "Description changed, by Fictional Editor",
    ]);
    expect(
      configDraftFields({ action: "created", changed: [], live: {} }, {}),
    ).toEqual([]);
    expect(
      configDraftFields(
        { action: "changed", changed: ["description"], live: {} },
        {},
      ),
    ).toEqual([
      {
        key: "description",
        field: { field: "description", oldValue: null, newValue: null },
      },
    ]);
  });

  it("names a person's old and new managers, the date, and their team's name", () => {
    const someone = (id: string, preferredName: string): Person => ({
      id,
      keyNumber: 1,
      preferredName,
      employeeId: id,
      positionId: "position-1",
      values: {},
      links: {},
    });
    const person: Person = {
      ...someone("p1", "Fictional Report"),
      manager: { id: "m2", preferredName: "Fictional New Manager" },
      managerFrom: "2026-10-01",
      teamName: "Fictional Team",
    };
    const fields = personDraftFields(
      person,
      {
        action: "changed",
        changed: ["managerId", "managerFrom", "teamName"],
        live: {
          managerId: "m1",
          managerFrom: "2024-03-01",
          values: {},
          links: {},
        },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
      [],
      [],
      now,
      [someone("m1", "Fictional Old Manager")],
    );
    expect(fields.map(({ field }) => field)).toEqual([
      {
        field: "managerId",
        oldValue: "Fictional Old Manager",
        newValue: "Fictional New Manager",
      },
      { field: "managerFrom", oldValue: "2024-03-01", newValue: "2026-10-01" },
      { field: "teamName", oldValue: null, newValue: "Fictional Team" },
    ]);
  });

  it.each([
    ["names", true, ["Blake Fictional"], ["Casey Fictional"]],
    ["leaves unnamed, with no people given,", false, [], []],
  ])(
    "%s the people a drafted link column links to, and those it linked live",
    (_, given, live, drafted) => {
      const mentor: Field = {
        id: "f1",
        keyNumber: 1,
        name: "Mentor",
        type: "record",
        listId: null,
        visibility: "general",
        linkedTable: "people",
        multiple: false,
        required: false,
      };
      const person = (id: string, preferredName: string) => ({
        id,
        keyNumber: 1,
        preferredName,
        employeeId: id,
        positionId: "position-1",
        values: {},
        links: {},
      });
      const [field] = personDraftFields(
        { ...person("p1", "Fictional Mentee"), linked: { f1: ["p3"] } },
        {
          action: "changed",
          changed: ["f1"],
          live: { values: {}, links: {}, linked: { f1: ["p2"] } },
          state: "waiting",
          madeBy: null,
          madeAt: null,
        },
        [mentor],
        [],
        now,
        given
          ? [person("p2", "Blake Fictional"), person("p3", "Casey Fictional")]
          : undefined,
      );
      expect(field?.field).toEqual({
        field: "value",
        column: "Mentor",
        oldValue: live,
        newValue: drafted,
      });
    },
  );

  it("names the features a drafted link column links to, and those it linked live", () => {
    const mainFeature: Field = {
      id: "f2",
      keyNumber: 2,
      name: "Main Feature",
      type: "record",
      listId: null,
      visibility: "general",
      linkedTable: "features",
      multiple: false,
      required: false,
    };
    const [field] = personDraftFields(
      {
        id: "p1",
        keyNumber: 1,
        preferredName: "Fictional Lead",
        employeeId: "p1",
        positionId: "position-1",
        values: {},
        links: {},
        linked: { f2: ["r2"] },
      },
      {
        action: "changed",
        changed: ["f2"],
        live: { values: {}, links: {}, linked: { f2: ["r1"] } },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
      [mainFeature],
      [],
      now,
      [],
      {
        features: [
          choice("r1", "Fictional Offline Sync", false),
          choice("r2", "Fictional Voice Notes", false),
        ],
      },
    );
    expect(field?.field).toEqual({
      field: "value",
      column: "Main Feature",
      oldValue: ["Fictional Offline Sync"],
      newValue: ["Fictional Voice Notes"],
    });
  });

  describe("a column linking to Projects", () => {
    const project: Field = {
      id: "f3",
      keyNumber: 3,
      name: "Main Project",
      type: "record",
      listId: null,
      visibility: "general",
      linkedTable: "projects",
      multiple: false,
      required: false,
    };
    // A draft linking a person to a project, with the records of the tables read given.
    const linkingDraft = (linked: LinkableRecords) =>
      personDraftFields(
        {
          id: "p1",
          keyNumber: 1,
          preferredName: "Fictional Lead",
          employeeId: "p1",
          positionId: "position-1",
          values: {},
          links: {},
          linked: { f3: ["r2"] },
        },
        {
          action: "changed",
          changed: ["f3"],
          live: { values: {}, links: {}, linked: {} },
          state: "waiting",
          madeBy: null,
          madeAt: null,
        },
        [project],
        [],
        now,
        [],
        linked,
      );

    it("names the records a draft links a person to", () => {
      const [field] = linkingDraft({
        projects: [choice("r2", "P-1 Fictional Harbour", false)],
      });
      expect(field?.field).toEqual({
        field: "value",
        column: "Main Project",
        oldValue: [],
        newValue: ["P-1 Fictional Harbour"],
      });
    });

    it("leaves out the change while the table's records weren't read", () => {
      expect(
        linkingDraft({
          features: [choice("r2", "Fictional Voice Notes", false)],
        }),
      ).toEqual([]);
    });
  });

  it("names the files a draft adds to a Files column and removes from it, as the change history does", () => {
    const flow = fictionalFile("Flow.pdf");
    const survey = fictionalFile("Survey.pdf");
    const lines = (live: object, files?: object) =>
      draftLines(
        { ...draft, action: "changed" },
        personDraftFields(
          {
            id: "p1",
            keyNumber: 1,
            preferredName: "Fictional Certified",
            employeeId: "p1",
            positionId: "position-1",
            values: {},
            links: {},
            ...files,
          },
          {
            action: "changed",
            changed: ["f1"],
            live: { values: {}, links: {}, ...live },
            state: "waiting",
            madeBy: null,
            madeAt: null,
          },
          [filesField("f1", "Certificates")],
          [],
          now,
        ),
      ).map(phraseText);
    expect([
      lines({}, { files: { f1: [survey] } }),
      lines({ files: { f1: [flow] } }),
    ]).toEqual([
      ["Certificates added: Survey.pdf, by Fictional Editor"],
      ["Certificates removed: Flow.pdf, by Fictional Editor"],
    ]);
  });

  it("gives a drafted day in a date column, and its live day, in words", () => {
    const lastReview: Field = {
      id: "f1",
      keyNumber: 1,
      name: "Last review",
      type: "date",
      listId: null,
      visibility: "general",
      multiple: false,
      required: false,
    };
    const [field] = personDraftFields(
      {
        id: "p1",
        keyNumber: 1,
        preferredName: "Fictional Reviewed",
        employeeId: "p1",
        positionId: "position-1",
        values: {},
        links: {},
        days: { f1: "2026-04-01" },
      },
      {
        action: "changed",
        changed: ["f1"],
        live: { values: {}, links: {}, days: { f1: "2026-03-14" } },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
      [lastReview],
      [],
      now,
    );
    expect(field?.field).toEqual({
      field: "value",
      column: "Last review",
      oldValue: formatDay("2026-03-14"),
      newValue: formatDay("2026-04-01"),
    });
  });

  it("gives a drafted effort in an Effort column in hours, and none where it was empty", () => {
    const rework: Field = {
      id: "f2",
      keyNumber: 2,
      name: "Rework",
      type: "effort",
      listId: null,
      visibility: "general",
      multiple: false,
      required: false,
    };
    const [field] = personDraftFields(
      {
        id: "p1",
        keyNumber: 1,
        preferredName: "Fictional Reworked",
        employeeId: "p1",
        positionId: "position-1",
        values: {},
        links: {},
        efforts: { f2: 20 },
      },
      {
        action: "changed",
        changed: ["f2"],
        live: { values: {}, links: {} },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
      [rework],
      [],
      now,
    );
    expect(field?.field).toEqual({
      field: "value",
      column: "Rework",
      oldValue: "",
      newValue: "20 hours",
    });
  });

  it("words a past manager not among the people shown as someone not shown, never none", () => {
    const [field] = personDraftFields(
      {
        id: "p3",
        keyNumber: 1,
        preferredName: "Fictional Moved Report",
        employeeId: "p3",
        positionId: "position-1",
        values: {},
        links: {},
      },
      {
        action: "changed",
        changed: ["managerId"],
        live: { managerId: "gone", values: {}, links: {} },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
      [],
      [],
      now,
      [],
    );
    expect(field?.field.oldValue).toBe("Someone not shown in People");
  });

  it("says a planned hire is filled, naming its person only when they are among the people shown", () => {
    const hire = (filler: string | null): Person => ({
      id: "h1",
      keyNumber: 1,
      kind: "planned-hire",
      preferredName: "",
      employeeId: "REQ-9001",
      positionId: "position-1",
      filler,
      values: {},
      links: {},
    });
    const filling = {
      action: "changed" as const,
      changed: ["filledBy"],
      live: { values: {}, links: {} },
      state: "waiting" as const,
      madeBy: "Fictional Editor",
      madeAt: null,
    };
    const starter: Person = {
      id: "p9",
      keyNumber: 1,
      preferredName: "Fictional Starter",
      employeeId: "E90001",
      values: {},
      links: {},
    };
    const lines = (person: Person) =>
      draftLines(
        { ...draft, action: "changed" },
        personDraftFields(person, filling, [], [], now, [starter]),
      ).map(phraseText);

    expect(lines(hire("p9"))).toEqual([
      "Filled by Fictional Starter, by Fictional Editor",
    ]);
    expect(lines(hire(null))).toEqual(["Filled, by Fictional Editor"]);
  });

  it("says which feature teams a fill's person leads, from their start", () => {
    // Given a hire leading two teams, and handing one over before its person starts
    const team = (id: string, name: string) => ({ id, name, colour: null });
    const hire: Person = {
      id: "h2",
      keyNumber: 1,
      kind: "planned-hire",
      preferredName: "",
      employeeId: "REQ-9002",
      filler: "p9",
      teamsCarried: [
        {
          team: team("t1", "Fictional Harbour"),
          leads: [{ leading: true, fromDate: "2030-01-01" }],
        },
        {
          team: team("t2", "Fictional Pier"),
          leads: [
            { leading: true, fromDate: "2030-01-01" },
            { leading: false, fromDate: "2030-02-01" },
          ],
        },
      ],
      values: {},
      links: {},
    };
    const starter: Person = {
      id: "p9",
      keyNumber: 1,
      preferredName: "Fictional Starter",
      employeeId: "E90002",
      startDate: "2030-03-01",
      featureTeams: [],
      values: {},
      links: {},
    };

    // When the fill's draft is put in words, its fill credited to who made it
    const filling = {
      action: "changed" as const,
      changed: ["filledBy"],
      live: { values: {}, links: {} },
      state: "waiting" as const,
      madeBy: "Fictional Editor",
      madeAt: null,
    };
    const lines = (people: Person[]) =>
      draftLines(
        {
          ...draft,
          action: "changed",
          madeAs: "Fictional Role",
          changedBy: { filledBy: "Fictional Filler" },
        },
        personDraftFields(hire, filling, [], [], now, people),
      ).map(phraseText);

    // Then the person leads only the team the hire still leads, credited as the fill is
    expect(lines([starter])).toEqual([
      "Filled by Fictional Starter, by Fictional Filler",
      "Fictional Starter leads Fictional Harbour, by Fictional Filler",
    ]);
    // And the person is named as a value, as the fill's own line names them
    const [, leads] = personDraftFields(hire, filling, [], [], now, [starter]);
    expect(leads?.phrase?.[0]).toEqual({ value: "Fictional Starter" });
    // And setting the fill back says they no longer lead it
    expect(leads && phraseText(fieldSetBack(leads))).toBe(
      "Fictional Starter no longer leads Fictional Harbour",
    );
    // And a reader who doesn't see who fills it is told of a person
    expect(lines([])).toEqual([
      "Filled, by Fictional Filler",
      "Person leads Fictional Harbour, Fictional Pier, by Fictional Filler",
    ]);
  });

  it("puts a field in its own words where it has them, as the Drafts page shows it", () => {
    const field = {
      field: "joins",
      oldValue: null,
      newValue: ["Fictional Pier"],
    };

    expect(
      phraseText(
        fieldPhrase({ key: "filledBy", field, phrase: ["Someone joins"] }),
      ),
    ).toBe("Someone joins");
    expect(
      phraseText(
        fieldPhrase({
          key: "employeeId",
          field: { field: "employeeId", oldValue: "E1", newValue: "E2" },
        }),
      ),
    ).toBe("ID from E1 to E2");
  });

  it("leaves an old manager unnamed when no people are given", () => {
    const [field] = personDraftFields(
      {
        id: "p4",
        keyNumber: 1,
        preferredName: "Fictional Menu Report",
        employeeId: "p4",
        positionId: "position-1",
        values: {},
        links: {},
      },
      {
        action: "changed",
        changed: ["managerId"],
        live: { managerId: "m1", values: {}, links: {} },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
      [],
      [],
      now,
    );
    expect(field?.field.oldValue).toBeNull();
  });

  it("words a person added with no manager or team as having none", () => {
    const fields = personDraftFields(
      {
        id: "p2",
        keyNumber: 1,
        preferredName: "Fictional Starter",
        employeeId: "p2",
        positionId: "position-1",
        values: {},
        links: {},
      },
      {
        action: "created",
        changed: ["managerId", "managerFrom", "teamName"],
        live: { values: {}, links: {} },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
      [],
      [],
      now,
    );
    expect(fields.map(({ field }) => field.newValue)).toEqual([
      null,
      null,
      null,
    ]);
    expect(fields.map(({ field }) => field.oldValue)).toEqual([
      null,
      null,
      null,
    ]);
  });

  const positions = {
    id: "positions",
    keyNumber: 1,
    name: "Positions",
    description: "",
    visibility: "general" as const,
    retired: false,
    builtIn: "positions" as const,
    choices: [
      {
        id: "position-1",
        label: "Engineer",
        description: "",
        retired: false,
      },
      { id: "position-2", label: "Tester", description: "", retired: false },
    ],
  };
  const person = (positionId: string): Person => ({
    id: "p3",
    keyNumber: 1,
    preferredName: "Fictional Mover",
    employeeId: "p3",
    positionId,
    values: {},
    links: {},
  });

  it("names positions by their labels, with none for one no longer in any list", () => {
    const wording = (
      positionId: string,
      action: "created" | "changed",
      live?: string,
    ) =>
      personDraftFields(
        person(positionId),
        {
          action,
          changed: ["positionId"],
          live: {
            values: {},
            links: {},
            ...(live === undefined ? {} : { positionId: live }),
          },
          state: "waiting",
          madeBy: null,
          madeAt: null,
        },
        [],
        [positions],
        now,
      ).map(({ field }) => [field.oldValue, field.newValue]);
    expect(wording("position-2", "changed", "position-1")).toEqual([
      ["Engineer", "Tester"],
    ]);
    expect(wording("position-1", "created")).toEqual([[null, "Engineer"]]);
    expect(wording("removed", "changed", "position-1")).toEqual([
      ["Engineer", null],
    ]);
  });

  it("names the day a change from another day takes effect, either way", () => {
    const [changed] = personDraftFields(
      person("position-2"),
      {
        action: "changed",
        changed: ["positionId"],
        live: { positionId: "position-1", values: {}, links: {} },
        takesEffect: { positionId: "2026-03-02" },
        state: "waiting",
        madeBy: null,
        madeAt: null,
      },
      [],
      [positions],
      now,
    );
    expect(
      changed === undefined
        ? []
        : [fieldPhrase(changed), fieldSetBack(changed)].map(phraseText),
    ).toEqual([
      "Position from Engineer to Tester on Mar 2, 2026",
      "Position from Tester to Engineer on Mar 2, 2026",
    ]);
  });
});
