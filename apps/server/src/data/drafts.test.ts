// SPDX-License-Identifier: Apache-2.0

// Unit tests for one kind's drafts and held records, picked from rows of several kinds read at once,
// and the refusal of a kind not read.

import type { drafts, privateChanges } from "@fathom/db";
import { describe, expect, it } from "vitest";
import { byKindRead, draftsOfKind, takingBackOfKind } from "./drafts.ts";

const viewer = "10000000-0000-4000-8000-000000000001";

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
  writtenAt: new Date("2026-01-01T00:00:00Z"),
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
  reason: null,
  writtenAt: new Date("2026-01-01T00:00:00Z"),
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

  it("keeps the published draft a private one stands over beside it, as everyone else sees it", () => {
    const rows = {
      published: [
        published("release", "r-1", 1),
        published("release", "r-2", 2),
      ],
      own: [unpublished("release", "r-1", 3), unpublished("release", "r-3", 4)],
    };
    const found = draftsOfKind("release", rows);

    expect(found.get("r-1")?.shared).toEqual(
      expect.objectContaining({
        fields: { name: "Fictional r-1" },
        state: "waiting",
      }),
    );
    expect(found.get("r-1")?.shared?.unpublished).toBeUndefined();
    expect(found.get("r-2")?.shared).toBeUndefined();
    expect(found.get("r-3")?.shared).toBeUndefined();
  });

  it("lays a private change over what the viewer is told of the published draft", () => {
    const rows = {
      published: [
        published("release", "r-1", 1),
        published("release", "r-2", 2),
      ],
      own: [unpublished("release", "r-1", 3)],
    };
    const told = { ...draftsOfKind("release", rows).get("r-1")?.shared };

    expect(
      draftsOfKind("release", rows, (draft) => ({
        ...draft,
        reason: "Told",
      })).get("r-1")?.shared,
    ).toEqual({ ...told, reason: "Told" });
    const untold = draftsOfKind("release", rows, () => undefined);
    expect(untold.get("r-1")).not.toHaveProperty("shared");
    expect(untold.has("r-2")).toBe(true);
  });

  it("leaves out a record of the kind the viewer wants no draft of", () => {
    const rows = {
      published: [published("release", "r-1", 1)],
      own: [unpublished("release", "r-1", 2, { fields: {} })],
    };

    expect(draftsOfKind("release", rows).has("r-1")).toBe(false);
  });
});

describe("the viewer's taking back of published drafts, as a read shows it", () => {
  it("is a private change holding no fields over the draft it takes back", () => {
    const rows = {
      published: [published("release", "r-1", 1)],
      own: [unpublished("release", "r-1", 2, { fields: {} })],
    };
    const found = takingBackOfKind("release", rows).get("r-1");

    expect(found).toEqual(
      expect.objectContaining({
        action: "changed",
        fields: {},
        unpublished: true,
      }),
    );
    expect(found?.shared).toEqual(
      expect.objectContaining({ fields: { name: "Fictional r-1" } }),
    );
  });

  it("leaves out changes of the viewer's own, and a taking back where nothing is published", () => {
    const rows = {
      published: [published("release", "r-1", 1)],
      own: [
        unpublished("release", "r-1", 2),
        unpublished("release", "r-2", 3, { fields: {} }),
      ],
    };

    expect(takingBackOfKind("release", rows).size).toBe(0);
  });

  it("leaves out a change setting back one value once the draft has another", () => {
    const back = {
      ...unpublished("release", "r-1", 2, { fields: {} }),
      startedFrom: { name: "Fictional r-1" },
    };
    const over = (fields?: Record<string, unknown>) => ({
      published: [published("release", "r-1", 1, fields)],
      own: [back],
    });
    const added = over({ name: "Fictional r-1", site: "x" });

    expect(takingBackOfKind("release", over()).size).toBe(1);
    expect(takingBackOfKind("release", added).size).toBe(0);
    expect(draftsOfKind("release", added).get("r-1")?.fields).toEqual({
      site: "x",
    });
  });

  it("holds nothing once the draft drops the other value the change was made beside", () => {
    const rows = {
      published: [published("release", "r-1", 1)],
      own: [
        {
          ...unpublished("release", "r-1", 2, { fields: { site: "x" } }),
          startedFrom: { name: "Fictional r-1" },
        },
      ],
    };

    expect(draftsOfKind("release", rows).has("r-1")).toBe(false);
    expect(takingBackOfKind("release", rows).get("r-1")).toMatchObject({
      fields: {},
      shared: { fields: { name: "Fictional r-1" } },
    });
  });

  it("is a private change taking back all the viewer is told of the published draft", () => {
    // Given a published name and site, and the viewer's change putting the name back as it is live
    const rows = {
      published: [published("release", "r-1", 1, { name: "Told", site: "x" })],
      own: [
        {
          ...unpublished("release", "r-1", 2, { fields: { site: "x" } }),
          startedFrom: { name: "Told" },
        },
      ],
    };

    // When they are told only of the name
    const found = takingBackOfKind("release", rows, (draft) => ({
      ...draft,
      fields: { name: "Told" },
    }));

    // Then their change takes it back, though it doesn't where they are told of both, or of neither
    expect(found.get("r-1")).toMatchObject({
      fields: {},
      unpublished: true,
      shared: { fields: { name: "Told" } },
    });
    expect(takingBackOfKind("release", rows).size).toBe(0);
    expect(takingBackOfKind("release", rows, () => undefined).size).toBe(0);
  });

  it("leaves out a taking back of another kind", () => {
    const rows = {
      published: [published("release", "r-1", 1)],
      own: [
        unpublished("release", "r-1", 2),
        unpublished("feature", "f-1", 3, { fields: {} }),
      ],
    };

    expect(takingBackOfKind("release", rows).size).toBe(0);
  });

  it("takes back a published draft that removes the record, as the live record shows it", () => {
    const rows = {
      published: [{ ...published("release", "r-1", 1), action: "deleted" }],
      own: [unpublished("release", "r-1", 2, { fields: {} })],
    };

    expect(takingBackOfKind("release", rows).get("r-1")?.shared?.action).toBe(
      "deleted",
    );
  });

  it("gives taking back a published draft that adds the record, which shows as that draft adds it", () => {
    const rows = {
      published: [{ ...published("release", "r-1", 1), action: "created" }],
      own: [unpublished("release", "r-1", 2, { fields: {} })],
    };

    expect(takingBackOfKind("release", rows).get("r-1")).toMatchObject({
      action: "changed",
      fields: {},
      shared: { action: "created" },
    });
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
