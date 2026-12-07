// SPDX-License-Identifier: Apache-2.0

// Tests for asking about many things at once: a key the server leaves out, answered as missing. One
// left out with no answer fails, as record-names.test.ts tests.

import { describe, expect, it, vi } from "vitest";
import { createBatcher } from "./batcher.ts";

const answering = (missing?: (key: string) => string) => {
  const send = vi.fn((keys: readonly string[]) =>
    Promise.resolve(keys.filter((key) => key !== "left out")),
  );
  const ask = createBatcher<string>(
    send,
    (run) => {
      run();
    },
    (answer) => answer,
    10,
    missing,
  );
  return { send, ask };
};

describe("a key the server leaves out", () => {
  it("is answered as missing, where the batcher is told how", async () => {
    const { send, ask } = answering((key) => `no ${key}`);
    await expect(ask("left out")).resolves.toBe("no left out");
    expect(send).toHaveBeenCalledTimes(1);
  });
});
