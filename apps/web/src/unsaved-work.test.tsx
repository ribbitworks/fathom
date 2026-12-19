// SPDX-License-Identifier: Apache-2.0

// Tests of the register of unsaved work: leaving the page or its tab asks about what is held, and
// nothing else does.

import { MantineProvider } from "@mantine/core";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { testTheme } from "./test-support.tsx";
import {
  placeOf,
  UnsavedWorkProvider,
  useUnsavedWork,
} from "./unsaved-work.tsx";

const question = { title: "Discard the new gadget?", keep: "Keep adding" };

// A page holding a gadget being added once Type is pressed.
function GadgetPage({ discard }: { discard: () => void }) {
  const [typed, setTyped] = useState(false);
  useUnsavedWork({
    question: typed ? question : undefined,
    discard: () => {
      setTyped(false);
      discard();
    },
  });
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setTyped(true);
        }}
      >
        Type
      </button>
    </>
  );
}

function renderGadgetPage() {
  const discard = vi.fn();
  const root = createRootRoute({
    component: () => (
      <MantineProvider theme={testTheme}>
        <UnsavedWorkProvider>
          <Outlet />
        </UnsavedWorkProvider>
      </MantineProvider>
    ),
  });
  const gadgets = createRoute({
    getParentRoute: () => root,
    path: "/gadgets",
    validateSearch: (search: Record<string, unknown>) =>
      search as { tab?: string; open?: string },
    component: () => <GadgetPage discard={discard} />,
  });
  const other = createRoute({
    getParentRoute: () => root,
    path: "/other",
    component: () => <h1>Other</h1>,
  });
  const router = createRouter({
    routeTree: root.addChildren([gadgets, other]),
    history: createMemoryHistory({ initialEntries: ["/gadgets"] }),
  });
  render(<RouterProvider router={router} />);
  // Leaves through the address, as a link or a tab does.
  const go = (to: string) => {
    act(() => {
      router.history.push(to);
    });
  };
  return { router, discard, go };
}

const asked = () =>
  screen.findByRole("dialog", { name: "Discard the new gadget?" });

describe("the register of unsaved work", () => {
  it("lets the page be left at once while nothing is held", async () => {
    const { go } = renderGadgetPage();
    await screen.findByRole("button", { name: "Type" });
    go("/other");
    expect(await screen.findByRole("heading", { name: "Other" })).toBeDefined();
  });

  it("asks before another page, staying with Keep adding", async () => {
    const { router, discard, go } = renderGadgetPage();
    await userEvent.click(await screen.findByRole("button", { name: "Type" }));
    go("/other");
    await userEvent.click(
      within(await asked()).getByRole("button", { name: "Keep adding" }),
    );
    expect(router.state.location.pathname).toBe("/gadgets");
    expect(discard).not.toHaveBeenCalled();
  });

  it("discards what is held and goes on with Discard", async () => {
    const { discard, go } = renderGadgetPage();
    await userEvent.click(await screen.findByRole("button", { name: "Type" }));
    go("/other");
    await userEvent.click(
      within(await asked()).getByRole("button", { name: "Discard" }),
    );
    expect(await screen.findByRole("heading", { name: "Other" })).toBeDefined();
    expect(discard).toHaveBeenCalledOnce();
  });

  it("asks before another tab, but not before details shown in place", async () => {
    const { router, go } = renderGadgetPage();
    await userEvent.click(await screen.findByRole("button", { name: "Type" }));
    go("/gadgets?open=g1");
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ open: "g1" });
    });
    expect(screen.queryByRole("dialog")).toBeNull();
    go("/gadgets?tab=old");
    expect(await asked()).toBeDefined();
  });

  it("forgets what a page held once it has gone", async () => {
    const { router, go } = renderGadgetPage();
    await userEvent.click(await screen.findByRole("button", { name: "Type" }));
    go("/other");
    await userEvent.click(
      within(await asked()).getByRole("button", { name: "Discard" }),
    );
    await screen.findByRole("heading", { name: "Other" });
    go("/gadgets");
    await screen.findByRole("button", { name: "Type" });
    go("/other");
    await screen.findByRole("heading", { name: "Other" });
    expect(router.state.location.pathname).toBe("/other");
  });
});

describe("the place an address shows", () => {
  it("is its page and its tab, whatever else the address holds", () => {
    expect(
      placeOf({ pathname: "/projects", search: { tab: "milestones" } }),
    ).toBe(
      placeOf({
        pathname: "/projects",
        search: { tab: "milestones", open: "m1" },
      }),
    );
    expect(placeOf({ pathname: "/projects", search: { tab: 2 } })).toBe(
      placeOf({ pathname: "/projects", search: {} }),
    );
  });
});
