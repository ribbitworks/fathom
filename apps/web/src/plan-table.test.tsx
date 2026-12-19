// SPDX-License-Identifier: Apache-2.0

// Tests for what the plan's tables share: their records as they are live, and what their drafts
// change.

import type { Feature, Proposal } from "@fathom/shared";
import { describe, expect, it } from "vitest";
import { addedColumn } from "./added-columns.ts";
import { describeField } from "./changes.ts";
import { countedRecords } from "./live-records.ts";
import { phraseText } from "./phrase.tsx";
import {
  draftFieldsOf,
  identified,
  keptMilestonesReason,
  livePlanRecords,
  choicesAs,
  planRecordsAsShown,
  takenBackPlanRecords,
} from "./plan-table.tsx";
import { milestone, project, proposal } from "./test-projects-page.tsx";
import {
  feature,
  featureDraft,
  fictionalFile,
  filesField,
  recordDraft,
} from "./test-support.tsx";

describe("the plan's records as they are live", () => {
  const record = (more: Parameters<typeof milestone>[0]) =>
    milestone({ id: "c1", name: "Now", ...more });

  it("leaves out those only drafted to be added, and undoes a draft's other changes", () => {
    expect(
      livePlanRecords([
        record({}),
        record({ id: "c2", draft: recordDraft({ action: "created" }) }),
        record({ id: "c3", draft: recordDraft({ action: "deleted" }) }),
        record({
          id: "c4",
          draft: recordDraft({ changed: ["name"], live: { name: "Before" } }),
        }),
      ]).map(({ id, name, draft }) => ({ id, name, draft })),
    ).toEqual([
      { id: "c1", name: "Now", draft: undefined },
      { id: "c3", name: "Now", draft: undefined },
      { id: "c4", name: "Before", draft: undefined },
    ]);
  });

  it("gives a proposal its live values back, in its own fields and its added columns", () => {
    // Given a proposal whose draft renames it and changes a value in an added column
    const drafted: Proposal = proposal({
      name: "Drafted",
      values: { c1: ["drafted"] },
      draft: featureDraft({
        changed: ["name", "c1"],
        live: { name: "Live", values: { c1: ["live"] } },
      }),
    });

    // When it is shown as it is live
    const [live] = livePlanRecords([drafted]);

    // Then both have their live values back
    expect(live).toMatchObject({ name: "Live", values: { c1: ["live"] } });
    expect(live?.draft).toBeUndefined();
  });

  it("gives a milestone its live date and customer delivery back", () => {
    const live = { date: "2030-01-01", customerDelivery: false };

    const [shown] = livePlanRecords([
      record({
        draft: recordDraft({ changed: ["date", "customerDelivery"], live }),
      }),
    ]);

    expect(shown).toMatchObject(live);
  });

  it("gives a project its live fields and dates back", () => {
    const liveDates = { first: "2030-01-01", last: null, nextDelivery: null };

    const [live] = livePlanRecords([
      project({
        proposalIds: ["drafted"],
        liveDates,
        draft: recordDraft({
          changed: ["proposalIds"],
          live: { proposalIds: ["live"] },
        }),
      }),
    ]);

    expect(live).toMatchObject({ proposalIds: ["live"], dates: liveDates });
  });
});

describe("the plan's records as a Draft view shows them", () => {
  it("keeps a project's dates as its milestones' drafts move them where its own draft was rejected", () => {
    const dates = { first: "2030-02-01", last: null, nextDelivery: null };
    const [shown] = planRecordsAsShown("drafts", [
      project({
        name: "Drafted",
        dates,
        liveDates: { first: "2030-01-01", last: null, nextDelivery: null },
        draft: recordDraft({
          state: "rejected",
          changed: ["name"],
          live: { name: "Live" },
        }),
      }),
    ]);

    expect(shown).toMatchObject({ name: "Live", dates });
  });

  it("counts such a project in the metrics with those dates", () => {
    const dates = { first: "2030-02-01", last: null, nextDelivery: null };
    const rejected = project({
      dates,
      liveDates: { first: "2030-01-01", last: null, nextDelivery: null },
      draft: recordDraft({ state: "rejected", changed: ["name"] }),
    });

    const counted = countedRecords(
      "both",
      [rejected],
      [],
      [],
      () => undefined,
      livePlanRecords,
      takenBackPlanRecords,
    );

    expect(counted.drafted?.waiting.rows).toMatchObject([{ dates }]);
  });
});

describe("why a project's milestones keep it", () => {
  const removed = (name: string, state: "waiting" | "rejected") => ({
    id: name,
    name,
    draft: recordDraft({ action: "deleted", state }),
  });

  it("names the first milestone whose removal was rejected, counting the rest", () => {
    expect(
      keptMilestonesReason([
        removed("Fictional Kickoff", "rejected"),
        removed("Fictional Launch", "rejected"),
      ]),
    ).toBe("An Approver kept the milestone Fictional Kickoff and 1 other.");
    expect(
      keptMilestonesReason([removed("Fictional Kickoff", "rejected")]),
    ).toBe("An Approver kept the milestone Fictional Kickoff.");
  });

  it("is none while no removal of its milestones was rejected", () => {
    expect(
      keptMilestonesReason([
        { id: "own", name: "Fictional Kickoff" },
        removed("Fictional Launch", "waiting"),
      ]),
    ).toBeUndefined();
  });
});

describe("records offered to link to", () => {
  const record = (id: string, state?: "waiting" | "rejected") => ({
    id,
    name: id,
    ...(state === undefined
      ? {}
      : { draft: recordDraft({ action: "deleted", state }) }),
  });
  const retiredOf = (choices: ReturnType<typeof identified>) =>
    choices.filter(({ retired }) => retired).map(({ id }) => id);

  it("retire one drafted to be removed, but not one whose removal was rejected, as it stays", () => {
    expect(
      retiredOf(
        identified([
          record("live"),
          record("going", "waiting"),
          record("kept", "rejected"),
        ]),
      ),
    ).toEqual(["going"]);
  });

  it("retire any drafted to be removed where the column says so", () => {
    expect(
      retiredOf(
        identified(
          [record("live"), record("kept", "rejected")],
          ({ draft }) => draft?.action === "deleted",
        ),
      ),
    ).toEqual(["kept"]);
  });
});

describe("a table's choices", () => {
  interface Named {
    name: string;
    live?: Named;
  }
  const live: Named = { name: "live" };
  const choices: Named = { name: "drafted", live };

  it("are the live ones for live columns, where it has them", () => {
    expect([
      choicesAs(choices, true),
      choicesAs(choices, false),
      choicesAs(live, true),
    ]).toEqual([live, choices, live]);
  });
});

describe("what a record's draft changes", () => {
  it("names the files a draft adds to a Files column and removes from it, as the change history does", () => {
    const flow = fictionalFile("Flow.pdf");
    const survey = fictionalFile("Survey.pdf");
    const draft = featureDraft({
      changed: ["c1"],
      live: { files: { c1: [flow] } },
    });
    const record = feature({ files: { c1: [survey] }, draft });
    const [changed] = draftFieldsOf(
      [addedColumn<Feature, never>(filesField("c1", "Attachments"), [], [])],
      record,
      draft,
    );
    expect(changed).toBeDefined();
    if (changed === undefined) return;
    expect(phraseText(describeField(changed.field))).toBe(
      "Attachments added: Survey.pdf; Attachments removed: Flow.pdf",
    );
  });
});
