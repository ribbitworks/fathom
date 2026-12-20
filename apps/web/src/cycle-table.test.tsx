// SPDX-License-Identifier: Apache-2.0

// Tests for the Cycles tab's rows: each a record of its own, whatever its drafts do to its cycles.

import type {
  CyclePattern,
  DecidedKind,
  Release,
  ReleaseStream,
} from "@fathom/shared";
import { describe, expect, it } from "vitest";
import {
  type CycleRow,
  cycleColumns,
  cycleRows,
  cycleTable,
} from "./cycle-table.tsx";
import {
  fictionalCycle,
  fictionalPattern,
  fictionalRelease,
  fictionalStream,
} from "./test-releases.ts";
import { recordDraft } from "./test-support.tsx";

describe("the Cycles tab's rows", () => {
  it("keep a removed cycle apart from a moved one starting on its first day", () => {
    // Given a freeze drafted away, the cycle after it moved to start on the freeze's first day
    const stream = fictionalStream({
      patterns: [
        fictionalPattern({ draft: recordDraft({ changed: ["length"] }) }),
      ],
      cycles: [
        fictionalCycle("27.2", "2027-04-01", "2027-06-15"),
        fictionalCycle("27.3", "2027-06-16", "2027-09-30"),
      ],
      liveCycles: [
        fictionalCycle("27.2", "2027-04-01", "2027-06-15"),
        fictionalCycle("Freeze", "2027-06-16", "2027-06-30"),
        fictionalCycle("27.3", "2027-07-01", "2027-09-30"),
      ],
    });

    // Then each row is a record of its own
    const rows = cycleRows([stream], "both", "2027-05-15");
    expect(rows.map(({ name, draft }) => [name, draft?.action])).toEqual([
      ["27.2", undefined],
      ["27.3", "changed"],
      ["Freeze", "deleted"],
    ]);
    expect(new Set(rows.map(({ id }) => id)).size).toBe(rows.length);
  });

  it("name each cycle in the Cycle column, which holds its identifier", () => {
    const stream = fictionalStream({
      cycles: [fictionalCycle("27.2", "2027-04-01", "2027-06-15")],
    });
    const rows = cycleRows([stream], "both", "2027-05-15");
    const [cycle] = cycleColumns([stream], rows);

    expect(
      rows.map((row) => [cycle?.value(row), cycle?.recordName?.(row)]),
    ).toEqual([[[rows[0]?.cycleId], "27.2"]]);
  });

  describe("a cycle both a new length and its release's own draft change", () => {
    const patternId = "20000000-0000-4000-8000-000000000001";
    const releaseId = "30000000-0000-4000-8000-000000000001";
    // A new length that ends 27.1 a month early, and 27.1's release drafted to be renamed.
    const changedBoth = (
      release: Partial<Release> = {},
      pattern: Partial<CyclePattern> = {},
    ) =>
      fictionalStream({
        patterns: [
          fictionalPattern({
            draft: recordDraft({
              changed: ["length"],
              madeBy: "Pattern Maker",
            }),
            ...pattern,
          }),
        ],
        cycles: [fictionalCycle("27.1", "2027-01-01", "2027-02-28")],
        liveCycles: [fictionalCycle("27.1", "2027-01-01", "2027-03-31")],
        releases: [
          fictionalRelease({
            name: "Harbour",
            draft: recordDraft({
              changed: ["name"],
              live: { name: "Fictional One" },
              madeBy: "Release Maker",
            }),
            ...release,
          }),
        ],
      });
    const rowOf = (stream: ReleaseStream) => {
      const [row] = cycleRows([stream], "both", "2027-01-15");
      expect(row).toBeDefined();
      return row as CycleRow;
    };
    const decided = (stream: ReleaseStream, approves: DecidedKind[]) => {
      const row = rowOf(stream);
      const table = cycleTable({
        streams: [stream],
        rows: [row],
        day: "2027-01-15",
        onOpen: () => undefined,
        approves,
      });
      const menu = table.menuDecides?.(row);
      return {
        records: table.drafts([row.id]).records,
        decidable: table.decidable?.(row),
        menu: menu && { ...menu, approved: menu.approved.records },
      };
    };
    const both: DecidedKind[] = ["cycle-pattern", "release"];
    const pattern = { type: "cycle-pattern", id: patternId };
    const release = { type: "release", id: releaseId };
    const rejectedPattern = {
      draft: recordDraft({ changed: ["length"], state: "rejected" }),
    };
    const renamed = { changed: ["name"], live: { name: "Fictional One" } };
    const rejectedRelease = {
      draft: recordDraft({ ...renamed, state: "rejected" }),
    };
    const ownRelease = {
      draft: recordDraft({ ...renamed, needsOtherApprover: true }),
    };
    const unnamed = { approvedOf: undefined, rejectedOf: undefined };
    const harbours = { approvedOf: "Harbour", rejectedOf: "Harbour" };

    it("credits the Release to the release's draft and the rest to the new length", () => {
      const row = rowOf(changedBoth());

      expect(row.draft?.ref).toEqual(pattern);
      expect(row.draft?.changed).toEqual(
        expect.arrayContaining(["endsOn", "release", "releaseName"]),
      );
      expect(row.draft?.changedBy).toEqual({
        release: "Release Maker",
        releaseName: "Release Maker",
      });
      expect(row.subject).toBe(
        "Part of a change to the cycles of Fictional Majors from 27.1, and of a change to Harbour",
      );
    });

    it("names the release as it is live and as its draft renames it, in the menu", () => {
      const row = rowOf(changedBoth());
      const table = cycleTable({
        streams: [changedBoth()],
        rows: [row],
        day: "2027-01-15",
        onOpen: () => undefined,
        approves: both,
      });
      const named = table
        .draftFields(row, row.draft as NonNullable<CycleRow["draft"]>, [], [])
        .find(({ key }) => key === "release");
      expect(named?.field).toMatchObject({
        field: "Release",
        oldValue: "Fictional One",
        newValue: "Harbour",
      });
    });

    it("decides both drafts for a role approving both", () => {
      expect(decided(changedBoth(), both)).toEqual({
        records: [pattern, release],
        decidable: true,
        menu: { approved: [pattern, release], ...unnamed },
      });
    });

    it.each([
      ["the new length", ["cycle-pattern"], pattern, unnamed],
      ["the release's draft", ["release"], release, harbours],
    ] as const)(
      "decides %s alone for a role approving only it",
      (_case, approves, ref, names) => {
        expect(decided(changedBoth(), [...approves])).toEqual({
          records: [ref],
          decidable: true,
          menu: { approved: [ref], ...names },
        });
      },
    );

    it("decides the release's draft alone, named, where the new length was rejected", () => {
      expect(decided(changedBoth({}, rejectedPattern), both)).toEqual({
        records: [release],
        decidable: true,
        menu: { approved: [release], ...harbours },
      });
    });

    it("marks the Release by the release's own draft, waiting, though the new length was rejected", () => {
      const row = rowOf(changedBoth({}, rejectedPattern));
      expect([
        row.draft?.state,
        row.cellDrafts?.get("release")?.state,
        row.cellDrafts?.get("release")?.changed,
      ]).toEqual(["rejected", "waiting", ["release"]]);
    });

    it("credits the Release to whoever changed the release, and leaves the Release unmarked as it is live", () => {
      const row = rowOf(changedBoth({}, rejectedPattern));
      const table = cycleTable({
        streams: [],
        rows: [row],
        day: "2027-01-15",
        onOpen: () => undefined,
        approves: [],
      });
      expect([
        row.cellDrafts?.get("release")?.changedBy,
        table.liveRecords([row]).map(({ cellDrafts }) => cellDrafts),
      ]).toEqual([
        { release: row.cellDrafts?.get("release")?.madeBy },
        [undefined],
      ]);
    });

    it("decides the release's draft alone for a role approving only releases once the new length was rejected", () => {
      expect(
        decided(changedBoth({}, rejectedPattern), ["release"]).records,
      ).toEqual([release]);
    });

    it("approves the release's draft alone where the new length needs another approver", () => {
      expect(
        decided(
          changedBoth(
            {},
            {
              draft: recordDraft({
                changed: ["length"],
                needsOtherApprover: true,
              }),
            },
          ),
          both,
        ).menu,
      ).toEqual({
        approved: [release],
        approvedOf: "Harbour",
        rejectedOf: undefined,
      });
    });

    it("approves nothing, deciding both, where both drafts need another approver", () => {
      expect(
        decided(
          changedBoth(ownRelease, {
            draft: recordDraft({
              changed: ["length"],
              needsOtherApprover: true,
            }),
          }),
          both,
        ),
      ).toEqual({
        records: [pattern, release],
        decidable: true,
        menu: { approved: [], ...unnamed },
      });
    });

    it("decides the release's draft alone, but doesn't approve it, where it is the approver's own and the new length was rejected", () => {
      expect(decided(changedBoth(ownRelease, rejectedPattern), both)).toEqual({
        records: [release],
        decidable: true,
        menu: { approved: [], approvedOf: undefined, rejectedOf: "Harbour" },
      });
    });

    it("decides both drafts, approving the new length alone, where the release's draft is the approver's own", () => {
      expect(decided(changedBoth(ownRelease), both)).toEqual({
        records: [pattern, release],
        decidable: true,
        menu: { approved: [pattern], ...unnamed },
      });
    });

    it("decides nothing where the new length was rejected and the release's draft is too", () => {
      expect(
        decided(changedBoth(rejectedRelease, rejectedPattern), both),
      ).toEqual({
        records: [],
        decidable: false,
        menu: { approved: [], ...unnamed },
      });
    });

    it("decides the new length alone where the release's draft was rejected", () => {
      expect(decided(changedBoth(rejectedRelease), both)).toEqual({
        records: [pattern],
        decidable: true,
        menu: { approved: [pattern], ...unnamed },
      });
    });

    it("credits a cycle moved into another release to the new length alone", () => {
      // Given a new length that moves 27.2 into the next release, which has a draft of its own
      const stream = fictionalStream({
        patterns: [
          fictionalPattern({ draft: recordDraft({ changed: ["length"] }) }),
        ],
        cycles: [fictionalCycle("27.2", "2027-05-01", "2027-07-31")],
        liveCycles: [fictionalCycle("27.2", "2027-04-01", "2027-06-30")],
        releases: [
          fictionalRelease({
            firstCycle: "2027-04-01",
            lastCycle: "2027-04-01",
          }),
          fictionalRelease({
            id: "30000000-0000-4000-8000-000000000002",
            name: "Later",
            firstCycle: "2027-05-01",
            lastCycle: "2027-05-01",
            draft: recordDraft({ changed: ["shipsOn"] }),
          }),
        ],
      });

      // Then its row carries the new length alone
      const row = rowOf(stream);
      expect(row.draft?.release).toBeUndefined();
      expect(row.draft?.changedBy).toBeUndefined();
      expect(row.subject).not.toContain("Later");
    });
  });

  it("make the rows everyone else sees from the cycles a submitted pattern makes, under a private change to it", () => {
    // Given a private change to a submitted new length, which makes cycles of its own
    const stream = fictionalStream({
      patterns: [
        fictionalPattern({
          draft: recordDraft({
            changed: ["length"],
            live: { length: 3 },
            unpublished: true,
            shared: {
              action: "changed",
              state: "waiting",
              fields: { length: 2 },
              changed: ["length"],
            },
          }),
        }),
      ],
      cycles: [fictionalCycle("27.1", "2027-01-01", "2027-01-31")],
      publishedCycles: [fictionalCycle("27.1", "2027-01-01", "2027-02-28")],
      liveCycles: [fictionalCycle("27.1", "2027-01-01", "2027-03-31")],
    });
    const rows = cycleRows([stream], "both", "2027-01-15");
    const table = cycleTable({
      streams: [stream],
      rows,
      day: "2027-01-15",
      onOpen: () => undefined,
      approves: [],
    });

    // Then the submitted pattern's row ends where its cycle does, as its draft, not the private one
    expect(
      table.sharedRecords?.(rows).map(({ endsOn, draft }) => [
        endsOn,
        draft?.unpublished,
      ]),
    ).toEqual([["2027-02-28", undefined]]);
  });
});
