// SPDX-License-Identifier: Apache-2.0

// Tests for asking the names of the records keys name: every key a page shows asked for in one
// request, in requests of at most the most the server answers at once.

import { mostNamedKeys, type NamedKey } from "@fathom/shared";
import { describe, expect, it, vi } from "vitest";
import { createNameBatcher } from "./record-names.ts";

// A batcher whose requests are sent when the test says, answering each key as a feature.
function batcher(
  answer = (key: string): NamedKey => ({ key, kind: "feature" }),
) {
  const send = vi.fn((keys: readonly string[]) =>
    Promise.resolve(keys.map(answer)),
  );
  const runs: (() => void)[] = [];
  const nameOf = createNameBatcher(send, (run) => {
    runs.push(run);
  });
  const flush = () => {
    runs.splice(0).forEach((run) => {
      run();
    });
  };
  return { send, nameOf, flush };
}

describe("asking records' names", () => {
  it("asks for every key wanted together in one request, each once", async () => {
    const { send, nameOf, flush } = batcher((key) => ({
      key,
      kind: "feature",
      name: `Fictional ${key}`,
    }));
    const asked = [
      nameOf("FEATURE-1"),
      nameOf("FEATURE-2"),
      nameOf("FEATURE-1"),
    ];
    flush();
    expect(await Promise.all(asked)).toEqual([
      { key: "FEATURE-1", kind: "feature", name: "Fictional FEATURE-1" },
      { key: "FEATURE-2", kind: "feature", name: "Fictional FEATURE-2" },
      { key: "FEATURE-1", kind: "feature", name: "Fictional FEATURE-1" },
    ]);
    expect(send.mock.calls).toEqual([[["FEATURE-1", "FEATURE-2"]]]);
  });

  it("asks again for keys wanted after a request is sent", async () => {
    const { send, nameOf, flush } = batcher();
    const first = nameOf("FEATURE-1");
    flush();
    await first;
    const second = nameOf("FEATURE-2");
    flush();
    await second;
    expect(send.mock.calls).toEqual([[["FEATURE-1"]], [["FEATURE-2"]]]);
  });

  it(`asks for at most ${String(mostNamedKeys)} keys in each request`, async () => {
    const { send, nameOf, flush } = batcher();
    const keys = Array.from(
      { length: mostNamedKeys + 1 },
      (_, index) => `FEATURE-${String(index + 1)}`,
    );
    const asked = keys.map((key) => nameOf(key));
    flush();
    await Promise.all(asked);
    expect(send.mock.calls.map(([sent]) => sent.length)).toEqual([
      mostNamedKeys,
      1,
    ]);
  });

  it("fails each key whose request fails", async () => {
    const nameOf = createNameBatcher(
      () => Promise.reject(new Error("Offline")),
      (run) => {
        run();
      },
    );
    await expect(nameOf("FEATURE-1")).rejects.toThrow("Offline");
  });

  it("fails a key the answer leaves out", async () => {
    const nameOf = createNameBatcher(
      () => Promise.resolve([]),
      (run) => {
        run();
      },
    );
    await expect(nameOf("FEATURE-2")).rejects.toThrow("FEATURE-2 wasn't named");
  });
});
