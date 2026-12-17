// SPDX-License-Identifier: Apache-2.0

// Tests for a note open from one of the shared table's cells as another record's details are asked
// for: one changed is asked about first, any other closes, and its own record's details leave it.

import type { Field } from "@fathom/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  actions,
  colour,
  gadget,
  gadgetGrid,
  gadgetTable,
} from "./test-gadgets.tsx";

const words: Field = {
  ...colour,
  id: "f3",
  name: "Words",
  type: "note",
  listId: null,
};

const cell = (key: string, id = "g1") =>
  document.getElementById(`cell-${id}-${key}`) as HTMLElement;

const note = () => screen.queryByRole("region", { name: /^Words for / });

// Gadget g1's note open to write, from two clicks on its cell.
async function open() {
  const showDetails = vi.fn();
  const given = {
    gadgets: [gadget("g1"), gadget("g2")],
    fields: [words],
    table: { ...gadgetTable(), showDetails },
    given: actions(),
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      {gadgetGrid(given)}
    </QueryClientProvider>,
  );
  await userEvent.dblClick(cell("f3"));
  await screen.findByRole("textbox", { name: "Note" });
  return showDetails;
}

async function change() {
  await userEvent.click(screen.getByText("Markdown"));
  await userEvent.type(
    await screen.findByRole("textbox", { name: "Markdown" }),
    "Fictional",
  );
}

const showFrom = async (id: string) => {
  cell("name", id).focus();
  await userEvent.keyboard("{Control>}{Enter}{/Control}");
};

const shown = (id: string) => expect.objectContaining({ id }) as unknown;

describe("a note open from its cell", () => {
  it("is named for its record", async () => {
    await open();

    expect(
      screen.getByRole("region", { name: "Words for Gadget g1" }),
    ).toBeDefined();
  });

  it("is asked about, once changed, before another record's details show", async () => {
    const showDetails = await open();
    await change();

    await showFrom("g2");
    const question = await screen.findByRole("dialog", {
      name: "Discard changes to the note?",
    });
    expect(showDetails).not.toHaveBeenCalled();
    await userEvent.click(
      within(question).getByRole("button", { name: "Discard" }),
    );

    expect(showDetails).toHaveBeenCalledExactlyOnceWith(shown("g2"));
    await waitFor(() => {
      expect(note()).toBeNull();
    });
  });

  it("closes unasked, with nothing changed, as another record's details show", async () => {
    const showDetails = await open();

    await showFrom("g2");

    expect(showDetails).toHaveBeenCalledExactlyOnceWith(shown("g2"));
    expect(note()).toBeNull();
  });

  it("stays, changed or not, as its own record's details show", async () => {
    const showDetails = await open();
    await change();

    await showFrom("g1");

    expect(showDetails).toHaveBeenCalledExactlyOnceWith(shown("g1"));
    expect(note()).not.toBeNull();
  });
});
