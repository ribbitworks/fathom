// SPDX-License-Identifier: Apache-2.0

// Unit tests for discarding a published draft at once: what it refuses, and the words it refuses in.

import type { Database } from "@fathom/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Actor } from "../access.ts";
import { ConflictError } from "../errors.ts";
import { discardAtOnce } from "./discard-at-once.ts";
import { draftKeys } from "./draft-makers.ts";
import { discardUnpublished } from "./private-discards.ts";
import { publishUnpublished, stillPrivateIn } from "./unpublished.ts";

vi.mock("./unpublished.ts", () => ({
  stillPrivateIn: vi.fn(),
  publishUnpublished: vi.fn(),
}));
vi.mock("./drafts.ts", () => ({ lockDrafts: vi.fn() }));
vi.mock("./draft-makers.ts", () => ({ draftKeys: vi.fn() }));
vi.mock("./private-discards.ts", () => ({ discardUnpublished: vi.fn() }));
vi.mock("./record-decisions.ts", () => ({ discardRecordDraft: vi.fn() }));

type Row = { recordType: string; recordId: string };

const actor = { user: { id: "u1" } } as Actor;
const ownId = "3f0c2a52-8d1e-4b6a-9c3e-2a1b4c5d6e01";
const asked = { kind: "person", id: ownId } as const;
const own: Row = { recordType: "person", recordId: ownId };
const other: Row = {
  recordType: "person",
  recordId: "3f0c2a52-8d1e-4b6a-9c3e-2a1b4c5d6e02",
};

// A database whose user holds the private changes given before the discard.
function databaseWith(privateRows: Row[]): Database {
  const transaction = {
    select: () => ({ from: () => ({ where: () => privateRows }) }),
  };
  return {
    transaction: (run: (transaction: unknown) => unknown) => run(transaction),
  } as unknown as Database;
}

const discarding = (made: string | null) => (): Promise<string | null> =>
  Promise.resolve(made);

beforeEach(() => {
  vi.mocked(draftKeys).mockResolvedValue(new Set());
  vi.mocked(stillPrivateIn).mockReturnValue([own] as never);
  vi.mocked(publishUnpublished).mockResolvedValue({ total: 1, left: 0 });
  vi.mocked(discardUnpublished).mockClear();
  vi.mocked(publishUnpublished).mockClear();
});

describe("discarding a published draft at once", () => {
  it("submits what the discard changed, keeping the user's own side", async () => {
    await expect(
      discardAtOnce(databaseWith([]), actor, asked, discarding("set-1")),
    ).resolves.toBe("set-1");

    expect(publishUnpublished).toHaveBeenCalledWith(
      expect.anything(),
      actor,
      expect.anything(),
      "mine",
    );
  });

  it("submits nothing where the discard made no change", async () => {
    await expect(
      discardAtOnce(databaseWith([]), actor, asked, discarding(null)),
    ).resolves.toBeNull();

    expect(publishUnpublished).not.toHaveBeenCalled();
  });

  it("drops only the user's private change over the published draft asked about", async () => {
    const discard = vi.fn(discarding("set-1"));
    vi.mocked(draftKeys).mockResolvedValue(new Set([`person ${ownId}`]));

    await expect(
      discardAtOnce(databaseWith([own]), actor, asked, discard),
    ).resolves.toBeNull();

    expect(discardUnpublished).toHaveBeenCalledOnce();
    expect(discard).not.toHaveBeenCalled();
  });

  it("is refused where it changes another record the user has private changes to", async () => {
    vi.mocked(stillPrivateIn).mockReturnValue([own, other] as never);

    await expect(
      discardAtOnce(databaseWith([other]), actor, asked, discarding("set-1")),
    ).rejects.toThrow(
      "This discard changes records you have private changes to; submit or discard those first",
    );
    expect(publishUnpublished).not.toHaveBeenCalled();
  });

  it.each([
    ["left for another role", { total: 0, left: 1 }],
    ["held by another account's draft", { total: 0, left: 0, waiting: 1 }],
  ])("is refused where part of it is %s", async (_case, published) => {
    vi.mocked(publishUnpublished).mockResolvedValue(published);

    await expect(
      discardAtOnce(databaseWith([]), actor, asked, discarding("set-1")),
    ).rejects.toThrow(/so it can't take effect at once$/);
  });

  it("refuses in the discard's own words where what it changed no longer fits", async () => {
    vi.mocked(publishUnpublished).mockRejectedValue(
      new ConflictError(
        "The change to Fictional One no longer fits the data; change or discard it, then submit again",
      ),
    );

    await expect(
      discardAtOnce(databaseWith([]), actor, asked, discarding("set-1")),
    ).rejects.toThrow(
      new ConflictError(
        "The draft can't be discarded, as the change to Fictional One no longer fits the data",
      ),
    );
  });

  it.each([
    ["another refusal", new ConflictError("Fictional One: a reason")],
    ["an error", new Error("Fictional failure")],
  ])("passes %s on as it is", async (_case, error) => {
    vi.mocked(publishUnpublished).mockRejectedValue(error);

    await expect(
      discardAtOnce(databaseWith([]), actor, asked, discarding("set-1")),
    ).rejects.toBe(error);
  });
});
