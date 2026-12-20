// SPDX-License-Identifier: Apache-2.0

// Tests for what a list's menu says its choices' drafts change.

import type { List } from "@fathom/shared";
import { describe, expect, it, vi } from "vitest";
import { listRows, listTable } from "./lists-table.tsx";
import { choice, locations } from "./test-lists-page.tsx";
import { recordDraft } from "./test-support.tsx";

describe("a list's menu", () => {
  it("names no change to Choices where a choice's draft changes only its description", () => {
    const list = {
      ...locations,
      choices: [
        choice("c1", "Kestrel Bay", {
          description: "Main office.",
          draft: recordDraft({
            changed: ["description"],
            live: { description: "Head office." },
          }),
        }),
        ...locations.choices.slice(1),
      ],
    } as unknown as List;
    const [row] = listRows([list], "both");
    const table = listTable({
      lists: [list],
      shown: [list],
      unchangeable: new Map(),
      onOpen: vi.fn(),
      menuItems: vi.fn(),
    });

    expect(row?.draft?.changed).toEqual(["choices"]);
    expect(
      table.draftFields(
        row as NonNullable<typeof row>,
        row?.draft as NonNullable<NonNullable<typeof row>["draft"]>,
        [],
        [],
      ),
    ).toEqual([]);
  });
});
