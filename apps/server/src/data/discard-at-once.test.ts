// SPDX-License-Identifier: Apache-2.0

// Unit tests for discarding a published draft at once: what it submits, what it refuses, and the
// words it refuses in.

import type { Database } from "@fathom/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { discardAtOnce, submittedAtOnce } from "./discard-at-once.ts";
import { MisfitError } from "./misfit-error.ts";
import { takesSubmitted } from "./own-taken-back.ts";
import { publishUnpublished, stillPrivateIn } from "./unpublished.ts";

vi.mock("./unpublished.ts", () => ({
  stillPrivateIn: vi.fn(),
  publishUnpublished: vi.fn(),
}));
vi.mock("./record-decisions.ts", () => ({ discardRecordDraft: vi.fn() }));
vi.mock("./drafts.ts", () => ({ lockDrafts: vi.fn() }));
vi.mock("./own-taken-back.ts", () => ({
  takingBackOwn: (_: unknown, __: unknown, discard: () => unknown) => discard(),
  takesSubmitted: vi.fn(() => Promise.resolve(true)),
}));

const actor = { user: { id: "u1" } } as Actor;
const own = {
  recordType: "person",
  recordId: "3f0c2a52-8d1e-4b6a-9c3e-2a1b4c5d6e01",
};

const database = {
  transaction: (run: (transaction: unknown) => unknown) => run({}),
} as unknown as Database;

const discarding = (made: string | null) => (): Promise<string | null> =>
  Promise.resolve(made);

beforeEach(() => {
  vi.mocked(stillPrivateIn).mockReturnValue([own, own] as never);
  vi.mocked(publishUnpublished).mockReset();
  vi.mocked(publishUnpublished).mockResolvedValue({ total: 1, left: 0 });
});

describe("discarding a published draft at once", () => {
  it("submits what the discard changed, once each, keeping the user's own side", async () => {
    await expect(
      discardAtOnce(database, actor, discarding("set-1")),
    ).resolves.toBe("set-1");

    expect(publishUnpublished).toHaveBeenCalledWith(
      expect.anything(),
      actor,
      {
        drafts: expect.objectContaining({ people: [own.recordId] }) as object,
      },
      "mine",
      {
        changed: new Set([`person ${own.recordId}`]),
        discarded: new Set(),
      },
    );
  });

  it("submits nothing where the discard made no change", async () => {
    await expect(
      discardAtOnce(database, actor, discarding(null)),
    ).resolves.toBeNull();

    expect(publishUnpublished).not.toHaveBeenCalled();
  });

  it("submits nothing where it took back only the user's own private changes", async () => {
    vi.mocked(takesSubmitted).mockResolvedValueOnce(false);

    await expect(
      discardAtOnce(database, actor, discarding("set-1")),
    ).resolves.toBe("set-1");

    expect(publishUnpublished).not.toHaveBeenCalled();
  });

  it("submits nothing where nothing it changed is still private", async () => {
    vi.mocked(stillPrivateIn).mockReturnValue([] as never);

    await expect(
      discardAtOnce(database, actor, discarding("set-1")),
    ).resolves.toBe("set-1");

    expect(publishUnpublished).not.toHaveBeenCalled();
  });

  it("is refused where part of it was made as another role", async () => {
    vi.mocked(publishUnpublished).mockResolvedValue({ total: 0, left: 1 });

    await expect(
      discardAtOnce(database, actor, discarding("set-1")),
    ).rejects.toThrow(
      "Part of this was made as another role, so it can't take effect at once.",
    );
  });

  it("is refused where another account's waiting draft holds part of it", async () => {
    vi.mocked(publishUnpublished).mockResolvedValue({
      total: 0,
      left: 0,
      waiting: 1,
    });

    await expect(
      discardAtOnce(database, actor, discarding("set-1")),
    ).rejects.toThrow(
      "Another draft this would change is waiting. It must be approved, rejected or discarded first.",
    );
  });

  it("refuses an undo in the same words, where another's waiting draft holds part of it", async () => {
    vi.mocked(publishUnpublished).mockResolvedValue({
      total: 1,
      left: 0,
      waiting: 1,
    });

    await expect(
      database.transaction((transaction) =>
        submittedAtOnce(transaction, actor, "set-1"),
      ),
    ).rejects.toThrow(
      "Another draft this would change is waiting. It must be approved, rejected or discarded first.",
    );
  });

  it("submits nothing for an undo that put no submitted draft back", async () => {
    await database.transaction((transaction) =>
      submittedAtOnce(transaction, actor, null),
    );

    expect(publishUnpublished).not.toHaveBeenCalled();
  });

  it("refuses in the discard's own words where what it changed no longer fits", async () => {
    vi.mocked(publishUnpublished).mockRejectedValue(
      new MisfitError(
        "The change to Fictional One conflicts with changes made since.",
      ),
    );

    await expect(
      discardAtOnce(database, actor, discarding("set-1")),
    ).rejects.toEqual(
      new ConflictError(
        "The draft can't be discarded, as the change to Fictional One conflicts with changes made since.",
      ),
    );
  });

  it.each([
    ["another refusal", new ConflictError("Fictional One: a reason")],
    ["an error", new Error("Fictional failure")],
  ])("passes %s on as it is", async (_case, error) => {
    vi.mocked(publishUnpublished).mockRejectedValue(error);

    await expect(
      discardAtOnce(database, actor, discarding("set-1")),
    ).rejects.toBe(error);
  });
});
