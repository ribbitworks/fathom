// SPDX-License-Identifier: Apache-2.0

// Tests for what a page gives its table to offer a timeline.

import { renderHook } from "@testing-library/react";
import { expect, it } from "vitest";
import { useTimelineSwitch } from "./timeline-switch.tsx";

it("gives the table the same timeline until the page's mode changes", () => {
  const { result, rerender } = renderHook(
    ({ mode }) => useTimelineSwitch(mode),
    { initialProps: { mode: "table" } },
  );
  const { timeline } = result.current;
  rerender({ mode: "table" });
  expect(result.current.timeline).toBe(timeline);
  rerender({ mode: "timeline" });
  expect(result.current.timeline).toMatchObject({ shows: true });
});
