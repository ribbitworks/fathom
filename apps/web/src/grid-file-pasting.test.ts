// SPDX-License-Identifier: Apache-2.0

// Tests for files pasted into a table's Files cell: what is saved once they are sent, as the record
// is by then.

import type { FileRef } from "@fathom/shared";
import { act, renderHook } from "@testing-library/react";
import type { ClipboardEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import { addFiles } from "./file-adding.ts";
import { filesValue } from "./file-values.ts";
import { useFilePasting } from "./grid-file-pasting.ts";

vi.mock("./file-adding.ts", async (actual) => ({
  ...(await actual<typeof import("./file-adding.ts")>()),
  addFiles: vi.fn(),
}));

interface Held {
  id: string;
  files: string[];
}

const file = (id: string, name: string): FileRef => ({
  id,
  name,
  type: "png",
  size: 4,
});
const survey = file("a1b2c3d4-0000-4000-8000-000000000001", "survey.png");
const photo = file("a1b2c3d4-0000-4000-8000-000000000002", "photo.png");
const plan = file("a1b2c3d4-0000-4000-8000-000000000003", "plan.png");

const column = {
  key: "f1",
  label: "Documents",
  kind: "files",
  value: (record: Held) => record.files,
};

// A paste of one image, as the browser hands it over.
const paste = () =>
  ({
    clipboardData: {
      files: [new File(["png"], "photo.png", { type: "image/png" })],
    },
    preventDefault: vi.fn(),
  }) as unknown as ClipboardEvent;

// The pasting of a table holding the records given, with the upload held until resolved.
function pastingInto(records: Held[]) {
  let resolve: (sent: { added: FileRef[] }) => void = () => undefined;
  vi.mocked(addFiles).mockReturnValue(
    new Promise((settled) => {
      resolve = settled;
    }),
  );
  const saveTo = vi.fn();
  const grid = (held: Held[], changes = true) =>
    ({
      at: () => ({ row: { record: held[0], key: "p1" }, column }),
      onPaste: vi.fn(),
      records: held,
      rowKey: () => "p1",
      saveTo,
      setProblem: vi.fn(),
      changesFiles: () => changes,
    }) as unknown as Parameters<typeof useFilePasting>[0];
  const { result, rerender } = renderHook(
    ({ given }) => useFilePasting(given),
    { initialProps: { given: grid(records) } },
  );
  result.current.onPaste(paste(), { row: 0, column: 0 });
  const sent = async () => {
    await act(async () => {
      resolve({ added: [photo] });
      await Promise.resolve();
    });
  };
  return {
    saveTo,
    sent,
    nowHolding: (held: Held[], changes = true) => {
      rerender({ given: grid(held, changes) });
    },
  };
}

describe("pasting files into a cell", () => {
  it("adds them to the files the record holds once they are sent", async () => {
    const { saveTo, sent, nowHolding } = pastingInto([
      { id: "p1", files: filesValue([survey]) },
    ]);
    nowHolding([{ id: "p1", files: filesValue([plan, survey]) }]);
    await sent();
    expect(saveTo).toHaveBeenCalledWith(
      { record: { id: "p1", files: filesValue([plan, survey]) }, key: "p1" },
      column,
      filesValue([photo, plan, survey]),
    );
  });

  it("saves nothing once the record has gone", async () => {
    const { saveTo, sent, nowHolding } = pastingInto([{ id: "p1", files: [] }]);
    nowHolding([]);
    await sent();
    expect(saveTo).not.toHaveBeenCalled();
  });

  it("saves nothing once the record may no longer be changed", async () => {
    const { saveTo, sent, nowHolding } = pastingInto([{ id: "p1", files: [] }]);
    nowHolding([{ id: "p1", files: [] }], false);
    await sent();
    expect(saveTo).not.toHaveBeenCalled();
  });
});
