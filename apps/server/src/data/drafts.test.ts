// SPDX-License-Identifier: Apache-2.0

// Unit tests for one kind's drafts and held records, picked from rows of several kinds read at once,
// and the refusal of a kind not read.

import type { drafts, privateChanges } from "@fathom/db";
import { describe, expect, it } from "vitest";
import { byKindRead, draftsOfKind, heldOfKind } from "./drafts.ts";

const viewer = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";

const published = (
  recordType: string,
  recordId: string,
  sequence: number,
  fields: Record<string, unknown> = { name: `Fictional ${recordId}` },
): typeof drafts.$inferSelect => ({
  recordType,
  recordId,
  action: "changed",
  fields,
  state: "waiting",
  reason: null,
  sequence,
});

const unpublished = (
  recordType: string,
  recordId: string,
  sequence: number,
  {
    userId = viewer,
    fields = { name: `Fictional ${recordId} Unpublished` },
  }: { userId?: string; fields?: Record<string, unknown> } = {},
): typeof privateChanges.$inferSelect => ({
  recordType,
  recordId,
  userId,
  setId: "20000000-0000-4000-8000-000000000001",
  action: "changed",
  fields,
  startedFrom: {},
  since: new Date("2026-01-01T00:00:00Z"),
  sequence,
});

describe("one kind's drafts, from the drafts of several kinds", () => {
  it("keeps only the kind's own, in the order made", () => {
    const rows = {
      published: [
        published("release", "r-2", 3),
        published("feature", "f-1", 2),
        published("release", "r-1", 1),
      ],
      own: [],
    };

    expect([...draftsOfKind("release", rows).keys()]).toEqual(["r-1", "r-2"]);
    expect([...draftsOfKind("feature", rows).keys()]).toEqual(["f-1"]);
    expect(draftsOfKind("project", rows).size).toBe(0);
  });

  it("puts the viewer's own unpublished drafts of the kind over the published, and nothing of another kind", () => {
    const rows = {
      published: [published("release", "r-1", 1)],
      own: [
        unpublished("release", "r-1", 2),
        unpublished("feature", "f-1", 3, {
          fields: { name: "Fictional Feature Unpublished" },
        }),
      ],
    };

    expect([...draftsOfKind("release", rows)]).toEqual([
      [
        "r-1",
        expect.objectContaining({
          fields: { name: "Fictional r-1 Unpublished" },
          unpublished: true,
        }) as unknown,
      ],
    ]);
    expect([...draftsOfKind("feature", rows)]).toEqual([
      [
        "f-1",
        expect.objectContaining({
          fields: { name: "Fictional Feature Unpublished" },
        }) as unknown,
      ],
    ]);
  });

  it("leaves out a record of the kind the viewer wants no draft of", () => {
    const rows = {
      published: [published("release", "r-1", 1)],
      own: [unpublished("release", "r-1", 2, { fields: {} })],
    };

    expect(draftsOfKind("release", rows).has("r-1")).toBe(false);
  });
});

describe("one kind's held records, from those of several kinds", () => {
  it("names who holds each record of the kind, and none of another kind", () => {
    const rows = [
      {
        row: unpublished("release", "r-1", 1, { userId: other }),
        holder: "Fictional Holder",
      },
      {
        row: unpublished("feature", "f-1", 2, { userId: other }),
        holder: "Fictional Other",
      },
    ];

    expect(heldOfKind("release", rows)).toEqual(
      new Map([
        [
          "r-1",
          {
            holderId: other,
            holder: "Fictional Holder",
            draft: expect.objectContaining({ unpublished: true }) as unknown,
          },
        ],
      ]),
    );
  });
});

describe("each kind's records, read with several kinds at once", () => {
  const ofKind = byKindRead(["release", "feature"], (recordType) => recordType);

  it("gives a kind that was read", () => {
    expect(ofKind("feature")).toBe("feature");
  });

  it("refuses a kind that wasn't read, rather than answer it has none", () => {
    expect(() => ofKind("project")).toThrow(
      "The project records were not read",
    );
  });
});
