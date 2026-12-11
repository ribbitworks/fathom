// SPDX-License-Identifier: Apache-2.0

// People's added columns' values in words before People has loaded.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { usePeopleColumnWords } from "./people-column-words.ts";

describe("added columns' values in words", () => {
  it("can't read a value before People has loaded", () => {
    const client = new QueryClient({
      defaultOptions: { queries: { enabled: false } },
    });
    const { result } = renderHook(() => usePeopleColumnWords(undefined), {
      wrapper: ({ children }: { children: ReactNode }) =>
        createElement(QueryClientProvider, { client }, children),
    });

    expect(
      result.current("f1", { links: {}, texts: { f1: "North 2" } }),
    ).toBeUndefined();
  });
});
