// SPDX-License-Identifier: Apache-2.0

// Tests for saving changes on a page whose saves answer with the rows they touched, or with all the
// page's data.

import { mergeRows, type RowsTouched } from "@fathom/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { type Saved, useSaving } from "./saving.ts";

// Semgrep can't parse typeof import() as a type argument.
type Notices = typeof import("./notices.tsx");

vi.mock("./notices.tsx", async (actual) => ({
  ...(await actual<Notices>()),
  notifyFailure: vi.fn(),
}));

interface Item {
  id: string;
  name: string;
}

interface Data {
  items: Item[];
}

const queryKey = ["saving-rows-test"];

const merge = (data: Data, rows: RowsTouched<Item>): Data => ({
  items: mergeRows(data.items, rows),
});

// The page's saving, over one client holding its data, with whether it asks to read it again.
function saving(merges = true, shared?: QueryClient) {
  const client = shared ?? new QueryClient();
  if (shared === undefined) {
    client.setQueryData<Data>(queryKey, {
      items: [
        { id: "a", name: "Ana" },
        { id: "b", name: "Ben" },
      ],
    });
  }
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const asksAgain = (key: readonly string[]) =>
    client.getQueryState(key)?.isInvalidated === true;
  const reads = () => Number(asksAgain(queryKey));
  const { result } = renderHook(
    () =>
      useSaving<Data, Item>({
        queryKey,
        removed: "Removed elsewhere.",
        blocked: false,
        merge: merges ? merge : undefined,
      }),
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  const data = () => client.getQueryData<Data>(queryKey);
  return { result, reads, asksAgain, data, invalidate, client };
}

// A change renaming Ben, shown at once, which saves when let go, answering as given.
function renaming(answer: () => Promise<string | null | Saved<Item, Data>>) {
  return {
    next: (data: Data) => ({
      items: data.items.map((item) =>
        item.id === "b" ? { ...item, name: "Benedict" } : item,
      ),
    }),
    save: answer,
    failure: "Could not save.",
  };
}

const answeredRows: Saved<Item> = {
  changeSetId: "set-1",
  rows: {
    changed: [
      { id: "b", name: "Benedict (draft)" },
      { id: "c", name: "Cal" },
    ],
    gone: ["a"],
  },
};

describe("a save answered with the rows it touched", () => {
  it("merges them in, reading the page's data no more, though the count of changes still moves", async () => {
    const { result, reads, data, invalidate } = saving();
    act(() => {
      result.current.save(renaming(() => Promise.resolve(answeredRows)));
    });
    await waitFor(() => {
      expect(data()?.items).toEqual([
        { id: "b", name: "Benedict (draft)" },
        { id: "c", name: "Cal" },
      ]);
    });
    expect(reads()).toBe(0);
    expect(
      invalidate.mock.calls.some(
        ([filters]) => filters?.queryKey?.[0] === "unpublished",
      ),
    ).toBe(true);
  });

  it("merges a dialog's saved rows in, reading the page's data no more", async () => {
    const { result, reads, data } = saving();
    act(() => {
      result.current.shown(
        renaming(() => Promise.resolve(null)).next,
        answeredRows,
      );
    });
    await waitFor(() => {
      expect(data()?.items).toEqual([
        { id: "b", name: "Benedict (draft)" },
        { id: "c", name: "Cal" },
      ]);
    });
    expect(reads()).toBe(0);
  });

  it("reads again what is kept under the data's key, such as a person's timeline", async () => {
    const { result, reads, asksAgain, client } = saving();
    const timeline = [...queryKey, "b", "timeline"];
    client.setQueryData(timeline, []);
    act(() => {
      result.current.save(renaming(() => Promise.resolve(answeredRows)));
    });
    await waitFor(() => {
      expect(asksAgain(timeline)).toBe(true);
    });
    expect(reads()).toBe(0);
  });

  it("merges them only once no change is still saving, showing the changes made until then", async () => {
    const { result, reads, data } = saving();
    let first: ((saved: Saved<Item>) => void) | undefined;
    let second: ((saved: Saved<Item>) => void) | undefined;
    act(() => {
      result.current.save(
        renaming(
          () =>
            new Promise((done) => {
              first = done;
            }),
        ),
      );
      result.current.save({
        next: (shown: Data) => ({
          items: [...shown.items, { id: "d", name: "Dee" }],
        }),
        save: () =>
          new Promise<Saved<Item>>((done) => {
            second = done;
          }),
        failure: "Could not add.",
      });
    });
    await waitFor(() => {
      expect(first).toBeDefined();
    });
    act(() => {
      first?.({
        changeSetId: "set-1",
        rows: { changed: [{ id: "b", name: "Benedict (draft)" }], gone: [] },
      });
    });
    await waitFor(() => {
      expect(second).toBeDefined();
    });
    // The first save's rows wait while the second still saves
    expect(data()?.items.map(({ name }) => name)).toEqual([
      "Ana",
      "Benedict",
      "Dee",
    ]);
    act(() => {
      second?.({
        changeSetId: "set-2",
        rows: { changed: [{ id: "d", name: "Dee (draft)" }], gone: [] },
      });
    });
    await waitFor(() => {
      expect(data()?.items.map(({ name }) => name)).toEqual([
        "Ana",
        "Benedict (draft)",
        "Dee (draft)",
      ]);
    });
    expect(reads()).toBe(0);
  });
});

describe("a save answered with all the page's data", () => {
  const answered: Data = { items: [{ id: "b", name: "Benedict (draft)" }] };

  it("shows it in place of the data, reading it no more, even on a page that merges no rows", async () => {
    const { result, reads, data } = saving(false);
    act(() => {
      result.current.save(
        renaming(() =>
          Promise.resolve({ changeSetId: "set-1", data: answered }),
        ),
      );
    });
    await waitFor(() => {
      expect(data()).toEqual(answered);
    });
    expect(reads()).toBe(0);
  });

  it("waits while a later save still saves, which then answers with both", async () => {
    const { result, reads, data } = saving(false);
    const both: Data = { items: [...answered.items, { id: "d", name: "Dee" }] };
    let second: ((saved: Saved<Item, Data>) => void) | undefined;
    act(() => {
      result.current.save(
        renaming(() =>
          Promise.resolve({ changeSetId: "set-1", data: answered }),
        ),
      );
      result.current.save({
        next: (shown: Data) => ({
          items: [...shown.items, { id: "d", name: "Dee" }],
        }),
        save: () =>
          new Promise<Saved<Item, Data>>((done) => {
            second = done;
          }),
        failure: "Could not add.",
      });
    });
    await waitFor(() => {
      expect(second).toBeDefined();
    });
    expect(data()?.items.map(({ name }) => name)).toEqual([
      "Ana",
      "Benedict",
      "Dee",
    ]);
    act(() => {
      second?.({ changeSetId: "set-2", data: both });
    });
    await waitFor(() => {
      expect(data()).toEqual(both);
    });
    expect(reads()).toBe(0);
  });
});

describe("a save answered with rows once the page's data is gone", () => {
  it("leaves no data, and reads none again", async () => {
    const { result, reads, data, client } = saving();
    let finish: ((saved: Saved<Item>) => void) | undefined;
    act(() => {
      result.current.save(
        renaming(
          () =>
            new Promise((done) => {
              finish = done;
            }),
        ),
      );
    });
    await waitFor(() => {
      expect(finish).toBeDefined();
    });
    client.removeQueries({ queryKey });
    act(() => {
      finish?.(answeredRows);
    });
    await waitFor(() => {
      expect(result.current).toBeDefined();
    });
    await act(async () => {
      await Promise.resolve();
    });
    expect(data()).toBeUndefined();
    expect(reads()).toBe(0);
  });
});

// A read of the page's data that never finishes.
const beginReading = (client: QueryClient) => {
  client
    .query({ queryKey, queryFn: () => new Promise<Data>(() => undefined) })
    .catch(() => undefined);
};

describe("a save made while the page's data is being read", () => {
  it("reads it again, as the save cancelled the read", async () => {
    const { result, reads, client } = saving();
    beginReading(client);
    act(() => {
      result.current.save(renaming(() => Promise.resolve(answeredRows)));
    });
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
  });

  it("reads it again when the read began before the save finished", async () => {
    const { result, reads, client } = saving();
    let finish: ((saved: Saved<Item>) => void) | undefined;
    act(() => {
      result.current.save(
        renaming(
          () =>
            new Promise((done) => {
              finish = done;
            }),
        ),
      );
    });
    await waitFor(() => {
      expect(finish).toBeDefined();
    });
    beginReading(client);
    act(() => {
      finish?.(answeredRows);
    });
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
  });
});

describe("saves from two pages showing the same data", () => {
  it("read it again when either was answered without rows", async () => {
    const first = saving();
    const second = saving(true, first.client);
    let finish: ((saved: string) => void) | undefined;
    act(() => {
      first.result.current.save(
        renaming(
          () =>
            new Promise((done) => {
              finish = done;
            }),
        ),
      );
      second.result.current.save(renaming(() => Promise.resolve(answeredRows)));
    });
    await waitFor(() => {
      expect(finish).toBeDefined();
    });
    act(() => {
      finish?.("set-1");
    });
    await waitFor(() => {
      expect(first.reads()).toBe(1);
    });
  });
});

describe("a save that can't be merged", () => {
  it("reads the page's data again when answered without rows", async () => {
    const { result, reads } = saving();
    act(() => {
      result.current.save(renaming(() => Promise.resolve("set-1")));
    });
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
  });

  it("reads it again when the page can't merge rows", async () => {
    const { result, reads, data } = saving(false);
    act(() => {
      result.current.save(renaming(() => Promise.resolve(answeredRows)));
    });
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
    expect(data()?.items.map(({ name }) => name)).toEqual(["Ana", "Benedict"]);
  });

  it("goes back to the data before, and reads it again, when the save fails", async () => {
    const { result, reads, data } = saving();
    act(() => {
      result.current.save(
        renaming(() => Promise.reject(new Error("Network down"))),
      );
    });
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
    expect(data()?.items.map(({ name }) => name)).toEqual(["Ana", "Ben"]);
  });
});
