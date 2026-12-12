// SPDX-License-Identifier: Apache-2.0

// Tests for saving changes on a page: that only the latest change made offers Undo, even when an
// earlier one finishes saving after a later one was made, a refused one read again only where it
// could have changed something, and which fields leave Cmd+Z to their own undo.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./api.ts";
import {
  changeMade,
  notifyFailure,
  notifySuccess,
  notifyUndoable,
} from "./notices.tsx";
import { isUndo, useSaving } from "./saving.ts";

// Semgrep can't parse typeof import() as a type argument.
type Notices = typeof import("./notices.tsx");

vi.mock("./notices.tsx", async (actual) => ({
  ...(await actual<Notices>()),
  notifyFailure: vi.fn(),
  notifySuccess: vi.fn(),
  notifyUndoable: vi.fn(),
}));

const queryKey = ["saving-test"];

// One client for the whole test, as the page has, holding the data changed.
function wrapperFor(client: QueryClient) {
  client.setQueryData(queryKey, { items: ["one"] });
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
  };
}

describe("saving a change", () => {
  it("only says what was done, without Undo, once a later change was made while it saved", async () => {
    // Given a change saving, which says what it did once saved
    const { result } = renderHook(
      () =>
        useSaving({ queryKey, removed: "Removed elsewhere.", blocked: false }),
      { wrapper: wrapperFor(new QueryClient()) },
    );
    let finish: ((changeSetId: string) => void) | undefined;
    act(() => {
      result.current.save({
        next: (data) => data,
        save: () =>
          new Promise<string>((resolve) => {
            finish = resolve;
          }),
        failure: "Could not save.",
        onSaved: (changeSetId, before) => {
          result.current.done("Removed the one.", changeSetId, before);
        },
      });
    });
    await waitFor(() => {
      expect(finish).toBeDefined();
    });
    // When another change is made before it finishes saving
    changeMade();
    act(() => {
      finish?.("change-set-1");
    });
    // Then it says what it did, without offering Undo
    await waitFor(() => {
      expect(notifySuccess).toHaveBeenCalledWith("Removed the one.");
    });
    expect(notifyUndoable).not.toHaveBeenCalled();
  });
});

describe("a read while a change saves", () => {
  type Items = { items: string[] };
  const read = (client: QueryClient, key = queryKey) =>
    act(async () => {
      await client.query({
        queryKey: key,
        queryFn: () => ({ items: ["one"] }),
      });
    });

  // Saves a change adding an item, beside another saving of the same data, giving how to answer it.
  async function saving(client: QueryClient) {
    const hooks = renderHook(
      () => [
        useSaving<Items>({ queryKey, removed: "Removed.", blocked: false }),
        useSaving<Items>({ queryKey, removed: "Removed.", blocked: false }),
      ],
      { wrapper: wrapperFor(client) },
    );
    let answer: ((changeSetId: string) => void) | undefined;
    let fail: ((error: Error) => void) | undefined;
    act(() => {
      hooks.result.current[0]?.save({
        next: (data) => ({ items: [...data.items, "two"] }),
        save: () =>
          new Promise<string>((resolve, reject) => {
            answer = resolve;
            fail = reject;
          }),
        failure: "Could not save.",
      });
    });
    await waitFor(() => {
      expect(client.getQueryData(queryKey)).toEqual({ items: ["one", "two"] });
    });
    const settled = async () => {
      await waitFor(() => {
        expect(client.isMutating()).toBe(0);
      });
    };
    return {
      hooks,
      answer: async () => {
        act(() => {
          answer?.("change-set-1");
        });
        await settled();
      },
      fail: async () => {
        act(() => {
          fail?.(new Error("down"));
        });
        await settled();
      },
    };
  }

  it("shows the change on what was read, once, though another page's saving reads the same data", async () => {
    // Given a change saving
    const client = new QueryClient();
    const { answer } = await saving(client);
    // When the data is read again before the server answers
    await read(client);
    // Then the item still shows, once
    expect(client.getQueryData(queryKey)).toEqual({ items: ["one", "two"] });
    await answer();
  });

  it("shows the changes of both savings of the same data on what was read, in the order made", async () => {
    // Given a change saving from each of two savings of the same data
    const client = new QueryClient();
    const { hooks, answer } = await saving(client);
    let third: ((changeSetId: string) => void) | undefined;
    act(() => {
      hooks.result.current[1]?.save({
        next: (data) => ({ items: [...data.items, "three"] }),
        save: () =>
          new Promise<string>((resolve) => {
            third = resolve;
          }),
        failure: "Could not save.",
      });
    });
    await waitFor(() => {
      expect(client.getQueryData(queryKey)).toEqual({
        items: ["one", "two", "three"],
      });
    });
    // When the data is read again before the server answers either
    await read(client);
    // Then both show, in the order made
    expect(client.getQueryData(queryKey)).toEqual({
      items: ["one", "two", "three"],
    });
    // The second is sent once the first is answered.
    const answered = answer();
    await waitFor(() => {
      expect(third).toBeDefined();
    });
    act(() => {
      third?.("change-set-2");
    });
    await answered;
  });

  it("shows the change on what was read once the page saving it has gone", async () => {
    // Given a change saving, from a page then left
    const client = new QueryClient();
    const { hooks, answer } = await saving(client);
    hooks.unmount();
    // When the data is read again before the server answers
    await read(client);
    // Then the item still shows
    expect(client.getQueryData(queryKey)).toEqual({ items: ["one", "two"] });
    await answer();
  });

  it("leaves other data read as it is", async () => {
    // Given a change saving
    const client = new QueryClient();
    const { answer } = await saving(client);
    // When other data is read
    await read(client, ["saving-test", "another day"]);
    // Then it is as read
    expect(client.getQueryData(["saving-test", "another day"])).toEqual({
      items: ["one"],
    });
    await answer();
  });

  it("shows what was read alone once the server has answered, whether saved or not", async () => {
    for (const answering of ["answer", "fail"] as const) {
      // Given a change answered
      const client = new QueryClient();
      const sent = await saving(client);
      await (answering === "answer" ? sent.answer() : sent.fail());
      // When the data is read again
      await read(client);
      // Then it is as read
      expect(client.getQueryData(queryKey)).toEqual({ items: ["one"] });
    }
  });
});

describe("a change the server refuses", () => {
  // Saves a change the server answers with the error given, its refusal shown in place when the
  // page says it could be.
  async function refusedWith(
    error: Error,
    shownInPlace = true,
    about?: string,
  ) {
    const onRefused = vi.fn(() => shownInPlace);
    const onFailed = vi.fn();
    const { result } = renderHook(
      () =>
        useSaving({ queryKey, removed: "Removed elsewhere.", blocked: false }),
      { wrapper: wrapperFor(new QueryClient()) },
    );
    vi.mocked(notifyFailure).mockClear();
    act(() => {
      result.current.save({
        next: (data) => data,
        save: () => Promise.reject(error),
        failure: "Could not save.",
        onFailed,
        onRefused,
        ...(about === undefined ? {} : { about }),
      });
    });
    await waitFor(() => {
      expect(onFailed).toHaveBeenCalledOnce();
    });
    return onRefused;
  }
  const taken = "Another customer has that name";

  it.each([400, 409])(
    "names a refused value (%i) under its field, with no notification",
    async (status) => {
      const onRefused = await refusedWith(
        new ApiError(status, taken, undefined, "name"),
      );
      expect(onRefused).toHaveBeenCalledWith({ reason: taken, field: "name" });
      expect(notifyFailure).not.toHaveBeenCalled();
    },
  );

  it("names a refusal about no field under the field the change was made in", async () => {
    const onRefused = await refusedWith(
      new ApiError(400, "Try again."),
      true,
      "members",
    );
    expect(onRefused).toHaveBeenCalledWith({
      reason: "Try again.",
      field: "members",
    });
    expect(notifyFailure).not.toHaveBeenCalled();
  });

  it("names a refusal in a notification when its field isn't shown", async () => {
    await refusedWith(new ApiError(409, taken, undefined, "name"), false);
    expect(notifyFailure).toHaveBeenCalledWith(taken);
  });

  it.each([
    ["a refusal about no field", new ApiError(409, "Try again.")],
    [
      "a refusal with no reason",
      new ApiError(400, undefined, undefined, "name"),
    ],
    ["a server error", new ApiError(500)],
  ])("names %s in a notification", async (_, error) => {
    const onRefused = await refusedWith(error);
    expect(onRefused).not.toHaveBeenCalled();
    expect(notifyFailure).toHaveBeenCalledOnce();
  });
});

describe("what a change the server refuses reads again", () => {
  // The reads asked for once a change failed with the error given, and the data shown then.
  async function readsAfter(error: Error) {
    const client = new QueryClient();
    const invalidated = vi.spyOn(client, "invalidateQueries");
    const { result } = renderHook(
      () =>
        useSaving({ queryKey, removed: "Removed elsewhere.", blocked: false }),
      { wrapper: wrapperFor(client) },
    );
    act(() => {
      result.current.save({
        next: () => ({ items: [] }),
        save: () => Promise.reject(error),
        failure: "Could not save.",
      });
    });
    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    await act(async () => {
      await Promise.resolve();
    });
    return {
      reads: invalidated.mock.calls.length,
      data: client.getQueryData(queryKey),
    };
  }

  it("is nothing for a refusal, the data shown as it was", async () => {
    // When a change is refused as conflicting
    const after = await readsAfter(
      new ApiError(409, "Chase by works out from Raised."),
    );

    // Then nothing is read again, and the data is as it was before the change
    expect(after).toEqual({ reads: 0, data: { items: ["one"] } });
  });

  it("is the data and what it changes, for a server error", async () => {
    // When a change fails on the server
    const after = await readsAfter(new ApiError(500));

    // Then the data is read again
    expect(after.reads).toBeGreaterThan(0);
  });
});

describe("Cmd+Z", () => {
  // Whether Cmd+Z, pressed with focus on the element, undoes the latest saved change, heard on the
  // page as the page hears it, after the element's own handlers.
  function undoesFrom(element: HTMLElement): boolean {
    // An element in a dialog is added with its dialog.
    const added = element.parentElement ?? element;
    document.body.append(added);
    let undoes = false;
    const onKey = (event: KeyboardEvent) => {
      undoes = isUndo(event);
    };
    document.addEventListener("keydown", onKey);
    element.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "z",
        metaKey: true,
        bubbles: true,
        cancelable: true,
      }),
    );
    document.removeEventListener("keydown", onKey);
    added.remove();
    return undoes;
  }

  // A note editor whose own undo takes away all its typing, leaving it empty.
  function noteEditorUndoingToEmpty() {
    const element = noteEditor("<p>Draft</p>");
    element.addEventListener("keydown", (event) => {
      element.innerHTML = "<p><br></p>";
      event.preventDefault();
    });
    return element;
  }

  function field(tag: "input" | "textarea", value: string, type?: string) {
    const element = document.createElement(tag);
    if (type !== undefined) element.setAttribute("type", type);
    element.value = value;
    return element;
  }

  // An empty field in a dialog over the page, such as New page opened from the sidebar, or in a side
  // panel, which covers a narrow screen as a dialog does.
  function inModal({ sidePanel = false } = {}) {
    const dialog = document.createElement("div");
    dialog.setAttribute("aria-modal", "true");
    if (sidePanel) dialog.setAttribute("data-side-panel", "");
    dialog.append(field("input", ""));
    return dialog.firstElementChild as HTMLElement;
  }

  function noteEditor(html: string) {
    const element = document.createElement("div");
    element.setAttribute("contenteditable", "true");
    element.innerHTML = html;
    return element;
  }

  it.each([
    ["a text field with text", "the typing", field("input", "Draft")],
    [
      "an email field with text",
      "the typing",
      field("input", "a@b.test", "email"),
    ],
    ["a text area with text", "the typing", field("textarea", "Draft")],
    ["the note editor with text", "the typing", noteEditor("<p>Draft</p>")],
    [
      "the note editor undoing all its typing",
      "the typing",
      noteEditorUndoingToEmpty(),
    ],
    ["an empty text field", "the saved change", field("input", "")],
    ["the empty note editor", "the saved change", noteEditor("<p><br></p>")],
    ["a checkbox", "the saved change", field("input", "on", "checkbox")],
    ["a button", "the saved change", document.createElement("button")],
    ["an empty field in a dialog over the page", "nothing", inModal()],
    [
      "an empty field in a side panel covering a narrow screen",
      "the saved change",
      inModal({ sidePanel: true }),
    ],
  ])("in %s undoes %s", (_name, undone, element) => {
    expect(undoesFrom(element)).toBe(undone === "the saved change");
  });
});
