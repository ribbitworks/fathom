// SPDX-License-Identifier: Apache-2.0

// Tests for a page under Mine at its caps, with the server's responses simulated: New column
// turned off on a page of the most columns, and rows past the most refused before any is sent.

import {
  type PrivatePage,
  privatePageCaps,
  tooManyColumns,
  tooManyRows,
} from "@fathom/shared";
import { act, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  followUps,
  nameField,
  pageAnswers,
  pageId,
  pagePath,
  row,
} from "./test-private-pages.ts";
import { changesSent, renderApp, serverAnswers } from "./test-support.tsx";

// A page of a few rows stands for one at the cap, as thousands take too long to draw here.
const { fewRows } = vi.hoisted(() => ({ fewRows: 3 }));
vi.mock(import("@fathom/shared"), async (shared) => {
  const actual = await shared();
  return {
    ...actual,
    privatePageCaps: { ...actual.privatePageCaps, rows: fewRows },
  };
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const opened = async (
  page: PrivatePage,
  answers: Record<string, () => Response> = {},
) => {
  const fetch = serverAnswers({
    ...pageAnswers(page),
    [`GET ${pagePath}`]: () => Response.json(page),
    ...answers,
  });
  renderApp(`/mine/${pageId}`);
  await screen.findByRole("grid", { name: "Follow-ups" });
  return fetch;
};

describe("a page of the most columns", () => {
  it("turns off New column, saying why above the table", async () => {
    // Given a page of as many columns as a page holds
    const page = followUps([]);
    const [first] = page.columns;
    if (first === undefined) throw new Error("Follow-ups has a first column");
    await opened({
      ...page,
      columns: Array.from({ length: privatePageCaps.columns }, (_, index) =>
        index === 0
          ? first
          : {
              ...first,
              id: `50000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
              name: `Column ${String(index + 1)}`,
            },
      ),
    });

    // Then New column is turned off, described by the line saying why
    const newColumn = screen.getByRole("button", { name: "New column" });
    expect(newColumn).toHaveProperty("disabled", true);
    expect(newColumn.getAttribute("aria-describedby")).toBe(
      screen.getByText(tooManyColumns).id,
    );
  });
});

describe("rows past the most a page holds", () => {
  it("are refused under the first, naming how many fit, with none sent", async () => {
    // Given a page two rows short of the most, whose server adds each row sent
    const page = followUps(
      Array.from({ length: fewRows - 2 }, (_, index) =>
        row(`r${String(index)}`, `Fictional row ${String(index)}`),
      ),
    );
    const fetch = await opened(page, {
      [`POST ${pagePath}/rows`]: () =>
        Response.json({ page, changeSetId: null }, { status: 201 }),
    });

    // When three rows are pasted into the empty row
    act(() => {
      document.getElementById(`cell-new-0-${nameField}`)?.focus();
    });
    await userEvent.paste("First fictional\nSecond fictional\nThird fictional");

    // Then they're refused, and nothing is sent
    expect(await screen.findByText(tooManyRows(2))).toBeDefined();
    expect(changesSent(fetch)).toEqual([]);

    // And once the last is cleared, the refusal goes, to be worked out again on the next try
    act(() => {
      document.getElementById(`cell-new-3-${nameField}`)?.focus();
    });
    await userEvent.keyboard("{Delete}");
    await waitFor(() => {
      expect(screen.queryByText(tooManyRows(2))).toBeNull();
    });

    // And leaving the rows adds the two that fit
    act(() => {
      document.getElementById(`cell-new-2-${nameField}`)?.focus();
    });
    await userEvent.keyboard("{Tab}");
    await waitFor(() => {
      expect(changesSent(fetch)).toHaveLength(2);
    });
  });
});
