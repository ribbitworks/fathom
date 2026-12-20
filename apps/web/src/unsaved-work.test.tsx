// SPDX-License-Identifier: Apache-2.0

// Tests of the register of unsaved work: leaving the page or its tab asks about what is held as it is
// left, and nothing else does.

import { MantineProvider } from "@mantine/core";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  useRouter,
} from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useRef, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { testTheme } from "./test-support.tsx";
import {
  placeOf,
  UnsavedWorkProvider,
  useUnsavedWork,
} from "./unsaved-work.tsx";

const question = { title: "Discard the new gadget?", keep: "Keep adding" };

// Work never holding anything, beside the gadget.
function EmptyWork({ discard }: { discard: () => void }) {
  useUnsavedWork({ question: undefined, discard });
  return null;
}

// A page holding a gadget being added once Type is pressed, once Type quietly is, without drawing
// the page again, or once its Name gives a value as it loses focus, which it can give up itself as it
// leaves.
function GadgetPage({
  discard,
  discardEmpty,
}: {
  discard: () => void;
  discardEmpty: () => void;
}) {
  const [typed, setTyped] = useState(false);
  const quietly = useRef(false);
  const router = useRouter();
  useUnsavedWork({
    get question() {
      return typed || quietly.current ? question : undefined;
    },
    discard: () => {
      setTyped(false);
      quietly.current = false;
      discard();
    },
  });
  return (
    <>
      <EmptyWork discard={discardEmpty} />
      <input
        aria-label="Name"
        onBlur={(event) => {
          if (event.currentTarget.value !== "") setTyped(true);
        }}
      />
      <button
        type="button"
        onClick={() => {
          quietly.current = true;
        }}
      >
        Type quietly
      </button>

      <button
        type="button"
        onClick={() => {
          setTyped(true);
        }}
      >
        Type
      </button>
      <button
        type="button"
        onClick={() => {
          setTyped(false);
          router.history.push("/other");
        }}
      >
        Give up and leave
      </button>
    </>
  );
}

function renderGadgetPage() {
  const discard = vi.fn();
  const discardEmpty = vi.fn();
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
    component: () => (
      <GadgetPage discard={discard} discardEmpty={discardEmpty} />
    ),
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
  return { router, discard, discardEmpty, go };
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

  it("discards what is held, and only that, and goes on with Discard", async () => {
    const { discard, discardEmpty, go } = renderGadgetPage();
    await userEvent.click(await screen.findByRole("button", { name: "Type" }));
    go("/other");
    await userEvent.click(
      within(await asked()).getByRole("button", { name: "Discard" }),
    );
    expect(await screen.findByRole("heading", { name: "Other" })).toBeDefined();
    expect(discard).toHaveBeenCalledOnce();
    expect(discardEmpty).not.toHaveBeenCalled();
  });

  it("does not ask about work the page gave up as it left", async () => {
    renderGadgetPage();
    await userEvent.click(await screen.findByRole("button", { name: "Type" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Give up and leave" }),
    );
    expect(await screen.findByRole("heading", { name: "Other" })).toBeDefined();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("asks about work held without the page drawn again", async () => {
    const { go } = renderGadgetPage();
    await userEvent.click(
      await screen.findByRole("button", { name: "Type quietly" }),
    );
    go("/other");
    expect(await asked()).toBeDefined();
  });

  it("asks about a value a field gives as leaving takes its focus", async () => {
    const { go } = renderGadgetPage();
    await userEvent.type(
      await screen.findByRole("textbox", { name: "Name" }),
      "Fictional gadget",
    );
    go("/other");
    expect(await asked()).toBeDefined();
  });

  it("asks once about a second leaving, which takes the place of the first", async () => {
    const { router, go } = renderGadgetPage();
    await userEvent.click(await screen.findByRole("button", { name: "Type" }));
    go("/other");
    await asked();
    go("/gadgets?tab=old");
    await waitFor(() => {
      expect(screen.getAllByRole("dialog")).toHaveLength(1);
    });
    await userEvent.click(
      within(await asked()).getByRole("button", { name: "Discard" }),
    );
    await waitFor(() => {
      expect(router.state.location.search).toEqual({ tab: "old" });
    });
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
