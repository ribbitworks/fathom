// SPDX-License-Identifier: Apache-2.0

// Tests for a page's New form: the details of the record it adds, shown at once and then as saved,
// and the form opened again with a refusal while they still show.

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useNewForm, useOpenOnce } from "./new-form.ts";

type Form = {
  name: string;
  refused?: readonly { column: string; message: string }[] | undefined;
};

const refusal = [{ column: "name", message: "Another has that name" }];

function rendered(start: {
  place?: string;
  opened?: string | undefined;
  held?: readonly string[];
}) {
  const onOpen = vi.fn();
  let made = 0;
  const hook = renderHook(
    ({ place, opened, held }) =>
      useNewForm<Form>({
        place,
        opened,
        addressOf: (saved) =>
          held.includes(saved) ? `address-${saved}` : undefined,
        onOpen,
        newId: () => {
          made += 1;
          return `draft-${String(made)}`;
        },
      }),
    {
      initialProps: {
        place: start.place ?? "projects",
        opened: start.opened,
        held: start.held ?? [],
      },
    },
  );
  return { ...hook, onOpen };
}

const added = (hook: ReturnType<typeof rendered>, name = "Harbour") => {
  act(() => {
    hook.result.current.start({ name });
  });
  let answer = {} as ReturnType<ReturnType<typeof useNewForm<Form>>["add"]>;
  act(() => {
    answer = hook.result.current.add({ name });
  });
  return answer;
};

describe("the form", () => {
  it("starts afresh at each New, and changes and closes", () => {
    const hook = rendered({});
    act(() => {
      hook.result.current.start({ name: "" });
    });
    const first = hook.result.current.key;
    act(() => {
      hook.result.current.update((form) => ({ ...form, name: "Pier" }));
    });
    expect(hook.result.current.form).toEqual({ name: "Pier" });
    act(() => {
      hook.result.current.close();
    });
    expect(hook.result.current.form).toBeUndefined();
    act(() => {
      hook.result.current.update((form) => ({ ...form, name: "Lost" }));
      hook.result.current.start({ name: "" });
    });
    expect(hook.result.current.key).toBe(first + 1);
    expect(hook.result.current.form).toEqual({ name: "" });
  });
});

describe("the added record's details", () => {
  it("show from its draft row at once, then as saved, opened once", () => {
    // Given an add
    const hook = rendered({});
    const { id, onSaved } = added(hook);

    // Then the form closes and the draft row's details show
    expect(id).toBe("draft-1");
    expect(hook.result.current.form).toBeUndefined();
    expect(hook.result.current.shown).toBe(id);

    // When it is saved, but not yet held
    act(() => {
      onSaved(["saved-1"]);
    });
    expect(hook.result.current.shown).toBe(id);

    // When the page holds it
    hook.rerender({ place: "projects", opened: undefined, held: ["saved-1"] });
    expect(hook.result.current.shown).toBe("saved-1");
    hook.rerender({ place: "projects", opened: undefined, held: ["saved-1"] });
    expect(hook.onOpen).toHaveBeenCalledExactlyOnceWith("address-saved-1");

    // When the address opens it, the page shows what the address does
    hook.rerender({
      place: "projects",
      opened: "address-saved-1",
      held: ["saved-1"],
    });
    expect(hook.result.current.shown).toBeUndefined();
  });

  it("keep showing the draft row when the server names no record", () => {
    const hook = rendered({});
    const { id, onSaved } = added(hook);
    act(() => {
      onSaved([undefined]);
    });
    expect(hook.result.current.shown).toBe(id);
  });

  it.each([
    ["another record is opened", { place: "projects", opened: "other" }],
    ["another place is shown", { place: "customers", opened: undefined }],
  ])("are left once %s, and its saving opens nothing", (_, next) => {
    const hook = rendered({});
    const { onSaved } = added(hook);
    hook.rerender({ ...next, held: ["saved-1"] });
    expect(hook.result.current.shown).toBeUndefined();
    act(() => {
      onSaved(["saved-1"]);
    });
    expect(hook.result.current.shown).toBeUndefined();
    expect(hook.onOpen).not.toHaveBeenCalled();
  });

  it("are left at the next add, whose own saving the first's leaves alone", () => {
    const hook = rendered({});
    const first = added(hook, "Pier");
    const second = added(hook, "Quay");
    act(() => {
      first.onSaved(["saved-1"]);
    });
    expect(hook.result.current.shown).toBe(second.id);
  });
});

describe("a refused add", () => {
  it("opens its form again while its details show, naming a refusal that comes after", () => {
    // Given an add whose details still show
    const hook = rendered({});
    const { onFailed } = added(hook);

    // When it fails, then a value's refusal comes
    let named = false;
    act(() => {
      onFailed();
      named = hook.result.current.refusedClosed(refusal);
    });

    // Then the form opens again with what was entered, and the refusal
    expect(named).toBe(true);
    expect(hook.result.current.shown).toBeUndefined();
    expect(hook.result.current.form).toEqual({
      name: "Harbour",
      refused: refusal,
    });
  });

  it("leaves its form closed once its details were left, for a notification to say it", () => {
    const hook = rendered({});
    const { onFailed } = added(hook);
    act(() => {
      hook.result.current.leave();
    });
    let named = true;
    act(() => {
      onFailed();
      named = hook.result.current.refusedClosed(refusal);
    });
    expect(named).toBe(false);
    expect(hook.result.current.form).toBeUndefined();
  });

  it("opens nothing once the page is left", () => {
    const hook = rendered({});
    const { onFailed } = added(hook);
    const { refusedClosed } = hook.result.current;
    hook.unmount();
    onFailed();
    expect(refusedClosed(refusal)).toBe(false);
  });
});

describe("opening a record once its address is known", () => {
  it("opens it once, though drawn again in strict mode, and again once known anew", () => {
    // Given a record's address known
    const opened: string[] = [];
    const hook = renderHook<undefined, { address: string | undefined }>(
      ({ address }) => {
        useOpenOnce(address, (known) => {
          opened.push(known);
        });
      },
      { initialProps: { address: "r1" }, reactStrictMode: true },
    );
    // When the page draws again
    hook.rerender({ address: "r1" });
    // Then it was opened once
    expect(opened).toEqual(["r1"]);
    // When the address goes, and is known again
    hook.rerender({ address: undefined });
    hook.rerender({ address: "r1" });
    // Then it is opened again
    expect(opened).toEqual(["r1", "r1"]);
  });
});
