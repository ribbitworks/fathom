// SPDX-License-Identifier: Apache-2.0

// Tests for saving a file through the browser's own download.

import { afterEach, describe, expect, it, vi } from "vitest";
import { saveBlob } from "./downloads.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("saving a file", () => {
  it("saves a file read from the server under its own name, through the browser's download", () => {
    // Given a browser saving what it is given
    vi.useFakeTimers();
    const made = vi.fn<(blob: Blob) => string>(() => "blob:fictional");
    const revoked = vi.fn();
    vi.stubGlobal(
      "URL",
      class extends URL {
        static override createObjectURL = made;
        static override revokeObjectURL = revoked;
      },
    );
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      names.push(this.download);
    });
    const blob = new Blob(["%PDF"]);

    // When it is saved
    saveBlob("site-survey.pdf", blob);

    // Then the browser saves it by its name, and lets go of it later
    expect(made).toHaveBeenCalledWith(blob);
    expect(names).toEqual(["site-survey.pdf"]);
    vi.runAllTimers();
    expect(revoked).toHaveBeenCalledWith("blob:fictional");
  });
});
