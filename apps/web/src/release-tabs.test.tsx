// SPDX-License-Identifier: Apache-2.0

// Tests for what the Releases page's tabs share: features targeting the cycles given, as drafts make
// them or as they are live, a row's Features column naming them, and the rows beside a record's
// details.

import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { cycleChoiceId } from "./projects.ts";
import type { GridDraft, GridRecord } from "./record-table.ts";
import { detailRows, featuresColumn, plannedFeatures } from "./release-tabs.ts";
import { streamId } from "./test-releases.ts";
import { featureDraft, fictionalFeature, testTheme } from "./test-support.tsx";

const otherStream = "10000000-0000-4000-8000-000000000009";
const first = cycleChoiceId(streamId, "2027-01-01");
const second = cycleChoiceId(streamId, "2027-04-01");
const target = (targetStreamId: string, targetCycle: string) => ({
  targetStreamId,
  targetCycle,
});

const features = [
  fictionalFeature({
    id: "60000000-0000-4000-8000-000000000001",
    name: "Fictional Sync",
    ...target(streamId, "2027-04-01"),
  }),
  fictionalFeature({
    id: "60000000-0000-4000-8000-000000000002",
    name: "Fictional Export",
    ...target(streamId, "2027-01-01"),
  }),
  fictionalFeature({
    id: "60000000-0000-4000-8000-000000000003",
    name: "Fictional Maps",
    ...target(otherStream, "2027-01-01"),
  }),
  fictionalFeature({
    id: "60000000-0000-4000-8000-000000000004",
    name: "Fictional Later",
  }),
  fictionalFeature({
    id: "60000000-0000-4000-8000-000000000005",
    name: "Fictional Moved",
    ...target(streamId, "2027-04-01"),
    draft: featureDraft({
      action: "changed",
      changed: ["targetCycle"],
      live: { targetCycle: "2027-01-01" },
    }),
  }),
  fictionalFeature({
    id: "60000000-0000-4000-8000-000000000006",
    name: "Fictional Removed",
    ...target(streamId, "2027-01-01"),
    draft: featureDraft({ action: "deleted" }),
  }),
  fictionalFeature({
    id: "60000000-0000-4000-8000-000000000007",
    name: "Fictional Added",
    ...target(streamId, "2027-01-01"),
    draft: featureDraft({ action: "created" }),
  }),
];

const planned = plannedFeatures(features);
const named = (listed: readonly { name: string }[]) =>
  listed.map(({ name }) => name);

describe("the plan's features as the tabs show them", () => {
  it("finds those targeting the cycles given, in the plan's order, as drafts make them", () => {
    expect([
      named(planned.in([first, second], false)),
      named(planned.in([cycleChoiceId(otherStream, "2027-01-01")], false)),
      named(planned.in([cycleChoiceId(streamId, "2027-07-01")], false)),
    ]).toEqual([
      [
        "Fictional Sync",
        "Fictional Export",
        "Fictional Moved",
        "Fictional Added",
      ],
      ["Fictional Maps"],
      [],
    ]);
  });

  it("finds them as they are live, where a draft moved, removed or added one", () => {
    expect([
      named(planned.in([first], true)),
      named(planned.in([second], true)),
    ]).toEqual([
      ["Fictional Export", "Fictional Moved", "Fictional Removed"],
      ["Fictional Sync"],
    ]);
  });
});

describe("the plan's features with a removal rejected", () => {
  it("keeps a feature whose removal was rejected among those drafts make", () => {
    // Given a feature on a cycle whose removal was rejected
    const rejected = fictionalFeature({
      name: "Fictional Rejected",
      ...target(streamId, "2027-01-01"),
      draft: featureDraft({ action: "deleted", state: "rejected" }),
    });

    // When the features on that cycle are found as drafts make them
    const found = plannedFeatures([rejected]).in([first], false);

    // Then the feature is still there
    expect(named(found)).toEqual(["Fictional Rejected"]);
  });
});

describe("a row's Features column", () => {
  interface Values {
    cycles: string[];
  }
  type Row = Values &
    GridRecord & {
      live: boolean;
      draft?: (GridDraft & { live: Values }) | undefined;
    };
  const column = featuresColumn<Values, Row>(
    "Features",
    planned,
    ({ cycles }) => cycles,
    "cycles",
  );

  it("names a row's features as drafts make them, or as they are live in a live row, read only", () => {
    expect([
      column.value({ id: "a", cycles: [second], live: false }),
      column.value({ id: "a", cycles: [second], live: true }),
      column.value({ id: "b", cycles: [], live: false }),
      column.readOnly,
      column.changesWith,
    ]).toEqual([
      [
        "60000000-0000-4000-8000-000000000001",
        "60000000-0000-4000-8000-000000000005",
      ],
      ["60000000-0000-4000-8000-000000000001"],
      [],
      true,
      ["cycles"],
    ]);
  });

  it("names the features of the cycles a draft's live values hold, as they are live", () => {
    expect(column.live({ live: { cycles: [second] } } as never)).toEqual([
      "60000000-0000-4000-8000-000000000001",
    ]);
  });

  it("keeps a row's features live where its draft names the same ones as they are live", () => {
    // Given rows whose drafts move their cycles, to none, to the same features and to others
    const moved = (cycles: string[], liveCycles: string[]): Row => ({
      id: "a",
      cycles,
      live: false,
      draft: {
        action: "changed",
        live: { cycles: liveCycles },
      } as Row["draft"],
    });

    // When each is asked whether it keeps its features as they are live
    const kept = [
      moved([], []),
      moved(
        [cycleChoiceId(otherStream, "2027-01-01")],
        [cycleChoiceId(otherStream, "2027-01-01")],
      ),
      moved([second], [first]),
      { id: "a", cycles: [], live: true },
    ].map((row) => column.keepsLive?.(row));

    // Then only those naming the same features both ways keep them
    expect(kept).toEqual([true, true, false, false]);
  });

  it("changes with no field when none is given", () => {
    expect(
      featuresColumn<Values, Row>("Features", planned, ({ cycles }) => cycles)
        .changesWith,
    ).toEqual([]);
  });

  it("names them in one line", () => {
    const { container } = render(
      <MantineProvider theme={testTheme}>
        {column.content?.({ id: "a", cycles: [first, second], live: false })}
      </MantineProvider>,
    );

    expect(container.querySelector("[data-tip]")?.textContent).toBe(
      "Fictional Sync, Fictional Export, Fictional Moved, Fictional Added",
    );
  });
});

describe("the rows beside a release's details", () => {
  interface Row {
    id: string;
    name: string;
    draft?: { action: string; state: string };
  }
  const id = "70000000-0000-4000-8000-000000000001";
  const rowsOf =
    ({ both = [], drafts = [] }: { both?: Row[]; drafts?: Row[] }) =>
    (show: "both" | "drafts") =>
      show === "both" ? both : drafts;
  const live = (row: Row): Row => ({ id: row.id, name: "Fictional Live" });

  it("keeps a release drafted to be removed beside its details where Drafts applied leaves it out", () => {
    const removed: Row = {
      id,
      name: "Fictional Gone",
      draft: { action: "deleted", state: "waiting" },
    };
    expect(
      detailRows(rowsOf({ both: [removed], drafts: [] }), live, id, "drafts"),
    ).toEqual({
      shown: removed,
      drafted: removed,
      live: { id, name: "Fictional Live" },
    });
  });

  it("shows a release whose rejected change is taken back as its row shows it, keeping its draft", () => {
    const draft = { action: "changed", state: "rejected" };
    const drafted: Row = { id, name: "Fictional Renamed", draft };
    const takenBack: Row = { id, name: "Fictional Live" };
    expect(
      detailRows(
        rowsOf({ both: [drafted], drafts: [takenBack] }),
        live,
        id,
        "drafts",
      )?.shown,
    ).toEqual({ id, name: "Fictional Live", draft });
  });

  it("has none for a release only drafted to be added in Live only", () => {
    const added: Row = {
      id,
      name: "Fictional New",
      draft: { action: "created", state: "waiting" },
    };
    expect(
      detailRows(rowsOf({ both: [added] }), () => undefined, id, "live"),
    ).toBeUndefined();
  });

  it("has none for a release its rows don't hold", () => {
    expect(detailRows(rowsOf({}), live, id, "both")).toBeUndefined();
  });
});
