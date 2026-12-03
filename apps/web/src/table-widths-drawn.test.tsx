// SPDX-License-Identifier: Apache-2.0

// Tests that a table's columns are sized by their text as the browser draws it, with its canvas
// simulated.

import { describe, expect, it, vi } from "vitest";
import { draftedItemWidth } from "./status-mark.tsx";
import { startingWidths, waiting } from "./test-support.tsx";
import { gadget, renderGadgets } from "./test-gadgets.tsx";
import { characterWidth } from "./text-width.ts";

// Every character drawn half as wide as a 0, which a table's characters are counted in. Given before
// any text is measured, since the canvas is made once.
vi.hoisted(() => {
  vi.stubGlobal(
    "OffscreenCanvas",
    class {
      getContext() {
        return {
          font: "",
          measureText: (text: string) => ({
            width: text === "0" ? 10 : text.length * 5,
          }),
        };
      }
    },
  );
});

const moved = { ...waiting, action: "changed" as const, moved: true };

describe("text as drawn", () => {
  it("sizes a column by how wide its values are drawn, not by their characters", () => {
    renderGadgets({ gadgets: [gadget("a", { code: "C".repeat(40) })] });
    expect(startingWidths()[1]).toContain("max(20ch,");
  });

  it("sizes the first column for a draft's box by how wide its word is drawn", () => {
    // Given a name 14 characters wide as drawn, with a box of 5: 3 for Moved, in smaller letters, and
    // 2 for the room around it
    renderGadgets({
      gadgets: [gadget("a", { name: "N".repeat(28), draft: moved })],
    });
    expect(startingWidths()[0]).toContain("max(19ch,");
  });

  it("gives a timeline's marks the pixels they are drawn in, not a table's characters", () => {
    // A dot, then a word of 5 characters, each 5 pixels, with the room around it
    expect(draftedItemWidth(moved, "both", undefined)).toBe(
      2 * characterWidth + 5 * 5 + 2 * characterWidth,
    );
  });
});
