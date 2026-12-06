// SPDX-License-Identifier: Apache-2.0

// For the tests of keys shown as their records: a server naming the records the reader is shown,
// and drawing inside Fathom, where links to records lead to their /go/ addresses.

import type { NamedKey } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { render, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, vi } from "vitest";
import { testTheme } from "./test-support.tsx";

// The names the reader is shown, by key.
export const shownNames: Record<string, string> = {
  "FEATURE-9": "Fictional Offline Sync",
  "RELEASE-4": "Fictional Harbor 3",
  "PAGE-4X9T": "Fictional reading list",
};

// The server, naming the keys above and answering any other by its kind alone.
export function serverNames() {
  const fetch = vi.fn((_url: string, init?: RequestInit) => {
    const { keys } = JSON.parse(init?.body as string) as { keys: string[] };
    const records = keys.map((key): NamedKey => {
      const kind = key.split("-")[0]?.toLowerCase() as NamedKey["kind"];
      // The keys are the test's own.
      // eslint-disable-next-line security/detect-object-injection
      const name = shownNames[key];
      return name === undefined ? { key, kind } : { key, kind, name };
    });
    return Promise.resolve(Response.json({ records }));
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

// Draws what is given inside Fathom, once it has drawn, giving back the router it is drawn in.
export async function inFathom(drawn: ReactNode, selector: string) {
  const root = createRootRoute({
    component: () => (
      <MantineProvider theme={testTheme}>{drawn}</MantineProvider>
    ),
  });
  const page = (path: string) =>
    createRoute({ getParentRoute: () => root, path });
  const router = createRouter({
    routeTree: root.addChildren([
      page("/"),
      page("/go/$kind/$keyNumber"),
      page("/go/$key"),
    ]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await waitFor(() => {
    expect(document.querySelector(selector)).not.toBeNull();
  });
  return router;
}

// Every key asked for, across every request.
export const keysSent = (fetch: ReturnType<typeof serverNames>) =>
  fetch.mock.calls.flatMap(
    ([, init]) => (JSON.parse(init?.body as string) as { keys: string[] }).keys,
  );

// A key whose record the reader is shown, drawn beside what is tested so a test can wait for its
// request before checking what else was asked; and that record as drawn once named.
export const knownKey = "#PAGE-4X9T";
export const knownRecord = "#PAGE-4X9T Fictional reading list";

// Each link drawn: its words, its address and the tab it opens in.
export const linksDrawn = () =>
  [...document.querySelectorAll("a")].map((link) => [
    link.textContent,
    link.getAttribute("href"),
    link.getAttribute("target"),
  ]);
