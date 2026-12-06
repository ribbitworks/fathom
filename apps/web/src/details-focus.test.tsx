// SPDX-License-Identifier: Apache-2.0

// Tests for where focus goes as a record's details open: the value they were opened at, while the
// opening is still under way, or else the record's name.

import { act, fireEvent, render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { focusOnOpening, useDetailsFocus } from "./details-focus.ts";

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

  it("shows the value asked for whole as it takes focus, however it comes to it", () => {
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
    shown.mockRestore();
  });
});
