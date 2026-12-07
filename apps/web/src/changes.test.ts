// SPDX-License-Identifier: Apache-2.0

// Tests for how the change history words changes: records' names and fields, choices' order, and
// classes.

import { type ChangedRecord, changedRecordKinds } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  describeEntry,
  describeField,
  describeRecord,
  describeValue,
} from "./changes.ts";

const order = (
  oldValue: string[],
  newValue: string[],
  name: string | null = "Levels",
): ChangedRecord => ({
  kind: "choice-order",
  action: "changed",
  name,
  list: null,
  draft: true,
  fields: [{ field: "order", oldValue, newValue }],
});

describe("a message", () => {
  const message = (
    action: string,
    oldValue: string | null,
    newValue: string | null,
    list: string | null = null,
  ): ChangedRecord => ({
    kind: "message",
    action,
    name: "Offline Sync",
    list,
    draft: false,
    fields: [{ field: "body", oldValue, newValue }],
  });

  it.each([
    ["created", null, "Fictional words", "posted"],
    ["changed", "Fictional before", "Fictional words", "edited"],
    ["deleted", "Fictional words", null, "deleted"],
  ])(
    "says it was %s on its record, with its words",
    (action, oldValue, newValue, verb) => {
      const words = describeRecord(message(action, oldValue, newValue));
      expect([words.sentence, words.words]).toEqual([
        `${verb} a message on Offline Sync`,
        { text: "Fictional words", of: "a message on Offline Sync" },
      ]);
    },
  );

  it("names the record its record belongs to", () => {
    expect(
      describeRecord(message("created", null, "Words", "Crane rollout"))
        .sentence,
    ).toBe("posted a message on Offline Sync, in Crane rollout");
  });

  it("shows no words where none were given", () => {
    expect(
      describeRecord({ ...message("created", null, null), fields: [] }).words,
    ).toBeUndefined();
  });
});

describe("a new order of a list's choices", () => {
  it("names the one choice moved, and where to", () => {
    expect(
      describeRecord(order(["P1", "P2", "M1"], ["P1", "M1", "P2"])).sentence,
    ).toBe("drafted moving M1 in Levels after P1");
    expect(
      describeRecord(order(["P1", "P2"], ["P2", "P1"], null)).sentence,
    ).toBe("drafted moving P2 in a list to the top");
  });

  it("says a new order when several moved, or when approved", () => {
    expect(
      describeRecord(order(["A", "B", "C", "D"], ["B", "A", "D", "C"]))
        .sentence,
    ).toBe("drafted a new order for Levels");
    expect(
      describeRecord(order(["P1", "P2"], ["P2", "P1"]), "approval").sentence,
    ).toBe("approved a new order for Levels");
  });

  it("names the list it belongs to elsewhere", () => {
    expect(describeRecord(order(["A"], ["A"]), "discard").sentence).toBe(
      "discarded the draft of the order of Levels",
    );
  });
});

const planRecord = (
  kind: ChangedRecord["kind"],
  name: string | null,
  list: string | null,
): ChangedRecord => ({
  kind,
  action: "created",
  name,
  list,
  draft: true,
  fields: [],
});

describe("the plan's records in the change history", () => {
  it.each([
    [
      "a schedule",
      planRecord("release-stream", "Fictional Majors", null),
      "drafted adding the schedule Fictional Majors",
    ],
    [
      "a change of cycles by its stream",
      planRecord("cycle-pattern", null, "Fictional Majors"),
      "drafted adding the cycles of Fictional Majors",
    ],
    [
      "a change of cycles whose stream is not named",
      planRecord("cycle-pattern", null, null),
      "drafted adding a schedule's cycles",
    ],
    [
      "a release with its stream",
      planRecord("release", "Fictional One", "Fictional Majors"),
      "drafted adding the release Fictional One in Fictional Majors",
    ],
    [
      "a release whose stream is not named",
      planRecord("release", "Fictional One", null),
      "drafted adding the release Fictional One",
    ],
    [
      "a planned hire by name",
      planRecord("planned-hire", "Fictional Engineer, TBD-7", null),
      "drafted adding the planned hire Fictional Engineer, TBD-7",
    ],
    [
      "a planned hire the reader may not name",
      planRecord("planned-hire", null, null),
      "drafted adding a planned hire",
    ],
    [
      "a feature team",
      planRecord("feature-team", "Fictional Harbour", null),
      "drafted adding the feature team Fictional Harbour",
    ],
    [
      "a feature",
      planRecord("feature", "Fictional Offline Sync", null),
      "drafted adding the feature Fictional Offline Sync",
    ],
    [
      "a customer",
      planRecord("customer", "Fictional Clinics", null),
      "drafted adding the customer Fictional Clinics",
    ],
    [
      "a project",
      planRecord("project", "Fictional Cranes", null),
      "drafted adding the project Fictional Cranes",
    ],
    [
      "a proposal",
      planRecord("proposal", "Fictional Bid", null),
      "drafted adding the proposal Fictional Bid",
    ],
    [
      "a milestone with its project",
      planRecord("milestone", "Fictional Handover", "Fictional Cranes"),
      "drafted adding the milestone Fictional Handover of Fictional Cranes",
    ],
    [
      "a milestone whose project is not named",
      planRecord("milestone", "Fictional Handover", null),
      "drafted adding the milestone Fictional Handover",
    ],
    [
      "an allocation by who it puts on which feature",
      planRecord("allocation", "Fictional Person on Fictional Sync", null),
      "drafted adding the allocation of Fictional Person on Fictional Sync",
    ],
    [
      "an allocation the reader may not name",
      planRecord("allocation", null, null),
      "drafted adding an allocation",
    ],
  ])("names %s", (_case, record, sentence) => {
    expect(describeRecord(record).sentence).toBe(sentence);
  });
});

describe("the plan's fields in the change history", () => {
  it("names them as their columns are", () => {
    expect(
      describeField({
        field: "featureIds",
        oldValue: ["Fictional Sync", "Fictional Export"],
        newValue: ["Fictional Export"],
      }),
    ).toEqual([
      { strong: "Features" },
      " from ",
      { value: "Fictional Sync, Fictional Export" },
      " to ",
      { value: "Fictional Export" },
    ]);
    expect(describeValue("statusId", "Fictional Planned")?.at(0)).toEqual({
      strong: "Status",
    });
  });

  it("names the table a link column links to, and any other as recorded", () => {
    expect(describeValue("linkedTable", "features")).toEqual([
      { strong: "Table" },
      " ",
      { value: "Features" },
    ]);
    expect(describeValue("linkedTable", "lists")?.at(-1)).toEqual({
      value: "lists",
    });
  });

  it("names a field by its kind's column where kinds differ", () => {
    const named = (kind: string) =>
      describeField({ field: "note", oldValue: null, newValue: "x" }, kind).at(
        0,
      );
    expect([named("feature"), named("release")]).toEqual([
      { strong: "Notes" },
      { strong: "Note" },
    ]);
  });

  it("names what an allocation is to: a feature or an activity", () => {
    const named = (field: string) =>
      describeValue(field, "Fictional Work")?.at(0);
    expect([named("featureId"), named("activityId")]).toEqual([
      { strong: "Feature" },
      { strong: "Activity" },
    ]);
  });

  it("names a project's and a proposal's own ID as its column does", () => {
    const named = (kind?: string) =>
      describeField(
        { field: "externalId", oldValue: null, newValue: "X-1" },
        kind,
      ).at(0);
    expect([named("project"), named("proposal"), named()]).toEqual([
      { strong: "Project ID" },
      { strong: "Proposal ID" },
      { strong: "ID" },
    ]);
  });
});

describe("files in the change history", () => {
  const files = (added: string[], removed: string[]) =>
    describeField({
      field: "value",
      column: "Attachments",
      oldValue: ["Flow.pdf"],
      newValue: ["Survey.pdf"],
      files: { added, removed },
    });

  it("names those added and those removed, not every file before and after", () => {
    expect(files(["Survey.pdf", "Plan.docx"], ["Flow.pdf"])).toEqual([
      { strong: "Attachments" },
      " added: ",
      { value: "Survey.pdf, Plan.docx" },
      "; ",
      { strong: "Attachments" },
      " removed: ",
      { value: "Flow.pdf" },
    ]);
    expect(files([], ["Flow.pdf"])).toEqual([
      { strong: "Attachments" },
      " removed: ",
      { value: "Flow.pdf" },
    ]);
  });

  it("words a change that adds and removes none as values are", () => {
    expect(files([], [])).toEqual([
      { strong: "Attachments" },
      " from ",
      { value: "Flow.pdf" },
      " to ",
      { value: "Survey.pdf" },
    ]);
  });
});

describe("how far a stream's cycles go in the change history", () => {
  it("names its last day Ends, and the day its cycles start up to Cycles until", () => {
    expect([
      describeField(
        { field: "endsOn", oldValue: null, newValue: "2027-03-31" },
        "release-stream",
      ),
      describeField(
        {
          field: "cyclesUntil",
          oldValue: "2028-11-14",
          newValue: "2028-12-31",
        },
        "release-stream",
      ).at(0),
    ]).toEqual([
      [{ strong: "Schedule ends" }, " filled in: ", { value: "Mar 31, 2027" }],
      { strong: "Cycles until" },
    ]);
  });
});

describe("a release's colour in the change history", () => {
  const colour = (oldValue: string | null, newValue: string | null) =>
    describeField({ field: "colour", oldValue, newValue }, "release");
  const from = (before: string, after: string) => [
    { strong: "Colour" },
    " from ",
    { value: before },
    " to ",
    { value: after },
  ];

  it("names the colours, the default as sea", () => {
    expect([
      colour("teal", "grape"),
      colour(null, "grape"),
      colour("teal", null),
    ]).toEqual([
      from("Teal", "Grape"),
      from("Sea", "Grape"),
      from("Teal", "Sea"),
    ]);
  });

  it("shows a colour the palette no longer has as sea", () => {
    expect(colour("beige", "teal")).toEqual(from("Sea", "Teal"));
  });

  it("words a colour field of another kind as any other field", () => {
    expect(
      describeField({ field: "colour", oldValue: null, newValue: "teal" }),
    ).toEqual([{ strong: "Colour" }, " filled in: ", { value: "teal" }]);
  });
});

describe("a value filled in or emptied in the change history", () => {
  it("says a value that was empty was filled in, with what it holds", () => {
    expect(
      describeField({
        field: "description",
        oldValue: null,
        newValue: "Fictional offices",
      }),
    ).toEqual([
      { strong: "Description" },
      " filled in: ",
      { value: "Fictional offices" },
    ]);
  });

  it("says a value emptied was emptied, with what it held", () => {
    expect(
      describeField({ field: "description", oldValue: "Where", newValue: "" }),
    ).toEqual([
      { strong: "Description" },
      " emptied, was ",
      { value: "Where" },
    ]);
  });
});

describe("a month in the change history", () => {
  const neededBy = (oldValue: string | null, newValue: string | null) =>
    describeField({ field: "neededBy", oldValue, newValue }, "feature");

  it("shows a month changed as a short month and its year", () => {
    expect(neededBy("2027-02", "2027-03")).toEqual([
      { strong: "Needed by" },
      " from ",
      { value: "Feb 2027" },
      " to ",
      { value: "Mar 2027" },
    ]);
  });

  it("shows a month filled in or cleared the same way", () => {
    expect([neededBy(null, "2027-02"), neededBy("2027-03", null)]).toEqual([
      [{ strong: "Needed by" }, " filled in: ", { value: "Feb 2027" }],
      [{ strong: "Needed by" }, " emptied, was ", { value: "Mar 2027" }],
    ]);
  });

  it("shows a feature's target cycle as the day it starts", () => {
    expect(
      describeField(
        {
          field: "targetCycle",
          oldValue: "2027-01-01",
          newValue: "2027-04-01",
        },
        "feature",
      ),
    ).toEqual([
      { strong: "Target cycle" },
      " from ",
      { value: "Jan 1, 2027" },
      " to ",
      { value: "Apr 1, 2027" },
    ]);
  });

  it("shows text that looks like a day or a month as typed", () => {
    expect([
      describeField(
        { field: "name", oldValue: "2027-01", newValue: "2027-02" },
        "release",
      ),
      describeField({
        field: "description",
        oldValue: null,
        newValue: "2027-02-14",
      }),
    ]).toEqual([
      [
        { strong: "Name" },
        " from ",
        { value: "2027-01" },
        " to ",
        { value: "2027-02" },
      ],
      [{ strong: "Description" }, " filled in: ", { value: "2027-02-14" }],
    ]);
  });

  it("shows a value in a day's or a month's field that is neither as recorded", () => {
    expect([
      describeField({ field: "endDate", oldValue: null, newValue: "soon" }),
      neededBy(null, "2027-02-14"),
    ]).toEqual([
      [{ strong: "End" }, " filled in: ", { value: "soon" }],
      [{ strong: "Needed by" }, " filled in: ", { value: "2027-02-14" }],
    ]);
  });
});

describe("a feature's estimate in the change history", () => {
  it("is named Effort and given in hours, as kept", () => {
    expect(
      describeField({ field: "estimateHours", oldValue: "8", newValue: "16" }),
    ).toEqual([
      { strong: "Effort" },
      " from ",
      { value: "8 hours" },
      " to ",
      { value: "16 hours" },
    ]);
  });
});

describe("a size's weight in the change history", () => {
  it("is named Weight and written as the reader's language writes numbers", () => {
    expect(
      describeField({ field: "weight", oldValue: "1200", newValue: "2.5" }),
    ).toEqual([
      { strong: "Weight" },
      " from ",
      { value: "1,200" },
      " to ",
      { value: "2.5" },
    ]);
  });
});

describe("the planning settings in the change history", () => {
  it("names them as one record, changed for everyone", () => {
    expect(
      describeRecord({
        kind: "planning-settings",
        action: "changed",
        name: null,
        list: null,
        draft: false,
        fields: [{ field: "hoursPerDay", oldValue: "8", newValue: "7.5" }],
      }).sentence,
    ).toBe("changed the planning settings");
  });

  it("names each setting, with percentages as such", () => {
    expect([
      describeField({ field: "hoursPerDay", oldValue: "8", newValue: "7.5" }),
      describeField({ field: "focusPercent", oldValue: "80", newValue: "70" }),
    ]).toEqual([
      [
        { strong: "Hours a day" },
        " from ",
        { value: "8" },
        " to ",
        { value: "7.5" },
      ],
      [
        { strong: "Default focus" },
        " from ",
        { value: "80%" },
        " to ",
        { value: "70%" },
      ],
    ]);
  });

  it("names the working days and the day a week starts on", () => {
    expect([
      describeField({
        field: "workingDays",
        oldValue: ["0", "1", "2", "3", "4"],
        newValue: ["0", "1", "2", "3", "6"],
      }),
      describeField({ field: "weekStartsOn", oldValue: "0", newValue: "6" }),
    ]).toEqual([
      [
        { strong: "Working days" },
        " from ",
        { value: "Mon, Tue, Wed, Thu, Fri" },
        " to ",
        { value: "Mon, Tue, Wed, Thu, Sun" },
      ],
      [
        { strong: "Week starts on" },
        " from ",
        { value: "Monday" },
        " to ",
        { value: "Sunday" },
      ],
    ]);
  });

  it("shows a day it does not know as recorded", () => {
    expect(
      describeField({ field: "weekStartsOn", oldValue: "0", newValue: "9" }),
    ).toContainEqual({ value: "9" });
  });
});

describe("a feature team's changes in the change history", () => {
  it("names its lead, members, and the days they join or leave", () => {
    expect([
      describeField({
        field: "leadId",
        oldValue: "Avery Fictional",
        newValue: "Blake Fictional",
      })[0],
      describeField({
        field: "members",
        oldValue: ["Avery Fictional"],
        newValue: ["Avery Fictional", "Blake Fictional"],
      })[0],
      describeField({ field: "memberFrom", oldValue: null, newValue: null }),
    ]).toEqual([
      { strong: "Feature lead" },
      { strong: "Members" },
      [{ strong: "Joining and leaving dates" }, " changed"],
    ]);
  });

  it("words a value of a record added or removed, or nothing without one", () => {
    expect([
      describeValue("leadId", "Avery Fictional"),
      describeValue("members", ["Avery Fictional", "Blake Fictional"]),
      describeValue("members", []),
      describeValue("leadId", null),
    ]).toEqual([
      [{ strong: "Feature lead" }, " ", { value: "Avery Fictional" }],
      [
        { strong: "Members" },
        " ",
        { value: "Avery Fictional, Blake Fictional" },
      ],
      undefined,
      undefined,
    ]);
  });
});

describe("a list or column added", () => {
  const added = (
    kind: ChangedRecord["kind"],
    visibility: string | null,
  ): ChangedRecord => ({
    kind,
    action: "created",
    name: "Lockers",
    list: null,
    draft: true,
    fields: [
      { field: "name", oldValue: null, newValue: "Lockers" },
      { field: "visibility", oldValue: null, newValue: visibility },
    ],
  });

  it("names its class beyond General", () => {
    expect(describeRecord(added("list", "confidential")).details).toEqual([
      [{ strong: "Class" }, " ", { value: "Confidential" }],
    ]);
    expect(
      describeRecord(added("field", "personal"), "approval").details,
    ).toEqual([[{ strong: "Class" }, " ", { value: "Personal" }]]);
  });

  it("names no class for General, for a column taking its list's, or for another record", () => {
    expect(describeRecord(added("list", "general")).details).toEqual([]);
    expect(describeRecord(added("field", null)).details).toEqual([]);
    expect(describeRecord(added("release", "personal")).details).toEqual([]);
    expect(
      describeRecord({ ...added("list", "personal"), action: "deleted" })
        .details,
    ).toEqual([]);
  });
});

describe("every kind of record in the change history", () => {
  const saved = (
    kind: string,
    action: string,
    name: string | null,
  ): ChangedRecord => ({
    kind,
    action,
    name,
    list: "Fictional Parent",
    draft: false,
    fields: [{ field: "name", oldValue: "Fictional Old", newValue: name }],
  });

  it.each(changedRecordKinds)("names the kind %s", (kind) => {
    for (const action of ["created", "changed", "deleted"]) {
      expect(
        describeRecord(saved(kind, action, "Fictional Thing")).sentence,
      ).not.toMatch(/\ba record\b/);
    }
  });

  it.each(changedRecordKinds)(
    "counts records of the kind %s added together",
    (kind) => {
      const lines = describeEntry({
        id: "00000000-0000-4000-8000-000000000001",
        kind: "edit",
        madeAt: "2026-10-30T15:00:00.000Z",
        madeBy: "Fictional Person",
        records: [
          saved(kind, "created", "Fictional One"),
          saved(kind, "created", "Fictional Two"),
        ],
      });
      for (const { sentence } of lines) {
        expect(sentence).not.toMatch(/\brecords?\b/);
      }
    },
  );

  it("names a kind it does not know generally", () => {
    expect(describeRecord(saved("unknown", "created", null)).sentence).toBe(
      "added a record",
    );
  });
});

describe("a private page's records in the change history", () => {
  it.each([
    [
      "a page",
      { kind: "private-page", name: "Fictional Reading", list: null },
      "added the private page Fictional Reading",
    ],
    [
      "a column on its page",
      { kind: "private-column", name: "Name", list: "Fictional Reading" },
      "added the column Name on Fictional Reading",
    ],
    [
      "a row on its page",
      { kind: "private-row", name: null, list: "Fictional Reading" },
      "added a row on Fictional Reading",
    ],
    [
      "a row whose page is not named",
      { kind: "private-row", name: null, list: null },
      "added a row",
    ],
  ])("names %s", (_case, named, sentence) => {
    expect(
      describeRecord({
        ...named,
        action: "created",
        draft: false,
        fields: [],
      }).sentence,
    ).toBe(sentence);
  });

  const entryOf = (records: ChangedRecord[]) =>
    describeEntry({
      id: "00000000-0000-4000-8000-000000000003",
      kind: "edit",
      madeAt: "2026-10-30T15:00:00.000Z",
      madeBy: "Fictional Person",
      records,
    }).map(({ sentence, names }) => ({ sentence, names }));
  const part = (
    kind: string,
    action: string,
    name: string | null,
    list: string | null = "Fictional Reading",
  ): ChangedRecord => ({
    kind,
    action,
    name,
    list,
    draft: false,
    fields: [],
  });

  it("puts a page added with its column in one line", () => {
    expect(
      entryOf([
        part("private-page", "created", "Fictional Reading", null),
        part("private-column", "created", "Pages"),
      ]),
    ).toEqual([
      {
        sentence:
          "added the private page Fictional Reading, with the column Pages",
        names: undefined,
      },
    ]);
  });

  it("puts a page removed with its columns and rows in one line, naming the columns", () => {
    expect(
      entryOf([
        part("private-page", "deleted", "Fictional Reading", null),
        part("private-column", "deleted", "Pages"),
        part("private-column", "deleted", "Title"),
        part("private-row", "deleted", null),
        part("private-row", "deleted", null),
      ]),
    ).toEqual([
      {
        sentence:
          "removed the private page Fictional Reading, with 2 columns and 2 rows",
        names: ["Pages", "Title"],
      },
    ]);
  });

  it("leaves apart a column of another page, and counts pages added alone", () => {
    expect(
      entryOf([
        part("private-page", "created", "Fictional Reading", null),
        part("private-page", "created", "Fictional Films", null),
        part("private-column", "created", "Pages", "Fictional Other"),
      ]),
    ).toEqual([
      {
        sentence: "added 2 private pages",
        names: ["Fictional Reading", "Fictional Films"],
      },
      {
        sentence: "added the column Pages on Fictional Other",
        names: undefined,
      },
    ]);
  });

  it("counts rows added together to their page", () => {
    const row: ChangedRecord = {
      kind: "private-row",
      action: "created",
      name: null,
      list: "Fictional Reading",
      draft: false,
      fields: [],
    };
    expect(
      describeEntry({
        id: "00000000-0000-4000-8000-000000000002",
        kind: "edit",
        madeAt: "2026-10-30T15:00:00.000Z",
        madeBy: "Fictional Person",
        records: [row, row],
      }).map(({ sentence }) => sentence),
    ).toEqual(["added 2 rows to Fictional Reading"]);
  });
});
