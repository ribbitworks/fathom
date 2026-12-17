// SPDX-License-Identifier: Apache-2.0

// Tests for where focus goes as a record's details open: the value they were opened at, while the
// opening is still under way, or else the record's name.

import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  addedAs,
  askedAgain,
  focusOnOpening,
  opensUnfocused,
  showOnOpening,
  useDetailsFocus,
} from "./details-focus.ts";
import * as focus from "./focus.ts";

vi.mock("./focus.ts", { spy: true });

function Details({ recordId }: { recordId: string }) {
  useDetailsFocus(recordId, "title");
  return (
    <section>
      <h2 id="title" tabIndex={-1}>
        {recordId}
      </h2>
      <button id="files" type="button">
        Add files
      </button>
    </section>
  );
}

describe("focus as a record's details open", () => {
  it("goes to the value they were opened at", async () => {
    const { rerender } = render(<Details recordId="r1" />);
    focusOnOpening("r2", "files");
    rerender(<Details recordId="r2" />);
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("files");
    });
  });

  it("goes to the name when that is asked for", async () => {
    const { rerender } = render(<Details recordId="r1" />);
    document.getElementById("files")?.focus();
    focusOnOpening("r2");
    rerender(<Details recordId="r2" />);
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("title");
    });
  });

  it.each([
    ["the value asked for before a question was answered", "files", "files"],
    ["the name with nothing asked for before it", undefined, "title"],
  ])("goes to %s", async (_, id, focused) => {
    const { rerender } = render(<Details recordId="r1" />);
    if (id !== undefined) focusOnOpening("r2", id);
    const askAgain = askedAgain();
    fireEvent.pointerDown(document.body);
    askAgain();
    rerender(<Details recordId="r2" />);
    await waitFor(() => {
      expect(document.activeElement?.id).toBe(focused);
    });
  });

  it("stays where it is for one opened by a click, bringing the files' row into view", () => {
    vi.useFakeTimers();
    try {
      const { rerender } = render(<Details recordId="r1" />);
      vi.runAllTimers();
      const files = document.getElementById("files") as HTMLElement;
      const inView = vi.spyOn(focus, "labelledRowInViewSoon");
      files.focus();

      showOnOpening("r2");
      rerender(<Details recordId="r2" />);
      vi.runAllTimers();
      expect(document.activeElement).toBe(files);
      expect(inView).not.toHaveBeenCalled();

      showOnOpening("r3", "files");
      rerender(<Details recordId="r3" />);
      vi.runAllTimers();
      expect(document.activeElement).toBe(files);
      expect(inView).toHaveBeenCalledExactlyOnceWith("files");
    } finally {
      vi.useRealTimers();
    }
  });

  it("goes to the name once a press has passed an opening that never came", async () => {
    const { rerender } = render(<Details recordId="r1" />);
    focusOnOpening("r2", "files");
    fireEvent.pointerDown(document.body);
    rerender(<Details recordId="r2" />);
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("title");
    });
  });

  it("goes to the name when the value asked for isn't shown", async () => {
    const { rerender } = render(<Details recordId="r1" />);
    focusOnOpening("r2", "notes");
    rerender(<Details recordId="r2" />);
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("title");
    });
  });

  it("stays where it is for a record opened without taking it, then goes to the next one's name", () => {
    // Given a record whose details are to open unfocused
    vi.useFakeTimers();
    try {
      opensUnfocused("r1");
      const { rerender } = render(<Details recordId="r1" />);
      vi.runAllTimers();
      expect(document.activeElement).toBe(document.body);

      // When another opens, Then it takes focus
      rerender(<Details recordId="r2" />);
      vi.runAllTimers();
      expect(document.activeElement?.id).toBe("title");
    } finally {
      vi.useRealTimers();
    }
  });

  it("marks the value asked for as the first a narrow screen's panel focuses", () => {
    const { rerender } = render(<Details recordId="r1" />);
    focusOnOpening("r2", "files");
    rerender(<Details recordId="r2" />);
    expect(
      document.getElementById("files")?.hasAttribute("data-autofocus"),
    ).toBe(true);
  });

  it("unmarks the value asked for before once another is asked for", () => {
    const { rerender } = render(<Details recordId="r1" />);
    focusOnOpening("r2", "files");
    rerender(<Details recordId="r2" />);
    focusOnOpening("r3", "title");
    rerender(<Details recordId="r3" />);
    expect(
      document.getElementById("files")?.hasAttribute("data-autofocus"),
    ).toBe(false);
    expect(
      document.getElementById("title")?.hasAttribute("data-autofocus"),
    ).toBe(true);
  });

  it("shows the value asked for whole as it takes focus, however it comes to it", async () => {
    const shown = vi
      .spyOn(Element.prototype, "scrollIntoView")
      .mockImplementation(() => undefined);
    const { rerender } = render(<Details recordId="r1" />);
    focusOnOpening("r2", "files");
    rerender(<Details recordId="r2" />);
    const files = document.getElementById("files") as HTMLElement;
    act(() => {
      files.focus();
    });
    expect(shown.mock.contexts).toContain(files);
    // Its opening's own focus comes on a later frame.
    await waitFor(() => {
      expect(shown.mock.calls.length).toBeGreaterThan(1);
    });
    shown.mockRestore();
  });

  it("stays where it is as a record being added is saved, and goes to the name of another opened", async () => {
    // Given a record's details shown from its draft row, with focus moved off its name
    const { rerender } = render(<Details recordId="r1" />);
    rerender(<Details recordId="pending-1" />);
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("title");
    });
    document.getElementById("files")?.focus();
    // When it is saved
    addedAs("pending-1", "r9");
    rerender(<Details recordId="r9" />);
    // Then focus stays where it was
    await act(async () => {
      await Promise.resolve();
    });
    expect(document.activeElement?.id).toBe("files");
    // When another record being added is followed by one opened from elsewhere
    rerender(<Details recordId="pending-2" />);
    document.getElementById("files")?.focus();
    rerender(<Details recordId="r2" />);
    // Then focus goes to its name
    await waitFor(() => {
      expect(document.activeElement?.id).toBe("title");
    });
  });
});
