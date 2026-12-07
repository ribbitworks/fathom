// SPDX-License-Identifier: Apache-2.0

// Tests for waiting on a page's changes still saving: at once with none, or where the page saves
// none, never for another page's, and otherwise until the last of them has saved or failed.

import { MutationObserver, QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { changesOf, savesSettled } from "./saves-settled.ts";

const people = changesOf(["people"]);
const projects = changesOf(["projects"]);

// A change saving under the key given until the test answers it, as saved or as failed; answering
// ends once the change has.
function saving(client: QueryClient, key: readonly unknown[]) {
  let settle: (saved: boolean) => void = () => undefined;
  const outcome = new Promise<boolean>((resolve) => {
    settle = resolve;
  });
  const observer = new MutationObserver(client, {
    mutationKey: key,
    mutationFn: async () => {
      if (!(await outcome)) throw new Error("Refused");
    },
  });
  const done = observer.mutate().catch(() => undefined);
  return async (saved: boolean) => {
    settle(saved);
    await done;
  };
}

// Whether a wait has ended, which it does before anything awaited after it ends.
function watched(waiting: Promise<void>) {
  const state = { ended: false };
  void waiting.then(() => {
    state.ended = true;
  });
  return state;
}

describe("waiting for a page's changes", () => {
  it("ends at once when none is saving", async () => {
    const waiting = watched(savesSettled(new QueryClient(), people));
    await Promise.resolve();
    expect(waiting.ended).toBe(true);
  });

  it("ends at once for another page's change, or where the page saves none", async () => {
    const client = new QueryClient();
    const answer = saving(client, projects);
    const ofPeople = watched(savesSettled(client, people));
    const ofNone = watched(savesSettled(client, undefined));
    await Promise.resolve();
    expect(ofPeople.ended).toBe(true);
    expect(ofNone.ended).toBe(true);
    await answer(true);
  });

  it("waits until the last of the page's changes has saved or failed", async () => {
    const client = new QueryClient();
    const answerFirst = saving(client, people);
    const answerSecond = saving(client, people);
    const waiting = watched(savesSettled(client, people));
    await answerFirst(true);
    expect(waiting.ended).toBe(false);
    await answerSecond(false);
    expect(waiting.ended).toBe(true);
  });
});
