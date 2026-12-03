// SPDX-License-Identifier: Apache-2.0

// Tests for each unit of effort's name in a column's menu, naming the conversions behind it, and for
// reading the conversions offline.

import { startingEffortConversions } from "@fathom/shared";
import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  effortColumnUnits,
  unitLabel,
  useEffortConversions,
} from "./effort.ts";
import { serverAnswers } from "./test-support.tsx";

const labels = (conversions: Parameters<typeof unitLabel>[1]) =>
  effortColumnUnits.map((unit) => unitLabel(unit, conversions));

describe("unitLabel", () => {
  it("names the conversions behind each unit after hours", () => {
    expect(labels(startingEffortConversions)).toEqual([
      "Hours",
      "Person-days (8 hours)",
      "Person-weeks (8h / PD, 5 days / PW)",
      "Person-months (8h / PD, 20 days / PM)",
      "Person-quarters (8h / PD, 60 days / PQ)",
    ]);
  });

  it("gives one hour and one day in the singular, and half hours as decimals", () => {
    expect(
      labels({ hoursPerDay: 1, daysPerWeek: 1, daysPerMonth: 1 }).slice(1, 3),
    ).toEqual(["Person-days (1 hour)", "Person-weeks (1h / PD, 1 day / PW)"]);
    expect(
      unitLabel(effortColumnUnits[0], {
        ...startingEffortConversions,
        hoursPerDay: 7.5,
      }),
    ).toBe("Hours");
    expect(labels({ ...startingEffortConversions, hoursPerDay: 7.5 })[1]).toBe(
      "Person-days (7.5 hours)",
    );
  });
});

describe("useEffortConversions", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
    vi.unstubAllGlobals();
  });

  it("waits while offline, before anything is drawn, until the conversions can be read", async () => {
    serverAnswers({
      "GET /api/effort-conversions": () =>
        Response.json(startingEffortConversions),
    });
    onlineManager.setOnline(false);
    const client = new QueryClient();
    const { result } = renderHook(
      () => useEffortConversions(undefined, { always: true }),
      {
        wrapper: ({ children }: { children: ReactNode }) =>
          createElement(QueryClientProvider, { client }, children),
      },
    );
    expect(result.current.loading).toBe(true);
    act(() => {
      onlineManager.setOnline(true);
    });
    await waitFor(() => {
      expect(result.current.conversions).toEqual(startingEffortConversions);
    });
    expect(result.current.loading).toBe(false);
  });
});
