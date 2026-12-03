// SPDX-License-Identifier: Apache-2.0

// Tests for handlers and values kept the same while a component is drawn again: each still calls the
// latest handler given, and changes only when what it stands for does.

import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  useMade,
  useSteady,
  useSteadyGiven,
  useSteadyMethods,
  useSteadyValue,
} from "./steady.ts";

describe("a steady handler", () => {
  it("stays the same, calling the latest one given", () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { result, rerender } = renderHook(({ given }) => useSteady(given), {
      initialProps: { given: first },
    });
    const kept = result.current;
    rerender({ given: latest });
    expect(result.current).toBe(kept);
    result.current();
    expect(latest).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
  });

  it("is none while none is given", () => {
    const given = vi.fn();
    const { result, rerender } = renderHook(
      ({ handler }) => useSteadyGiven(handler),
      { initialProps: { handler: undefined as (() => void) | undefined } },
    );
    expect(result.current).toBeUndefined();
    rerender({ handler: given });
    result.current?.();
    expect(given).toHaveBeenCalled();
  });
});

describe("steady handlers", () => {
  it("stay the same object while they have the same members and values, calling the latest", () => {
    const first = vi.fn();
    const latest = vi.fn();
    const { result, rerender } = renderHook(
      ({ given }) => useSteadyMethods(given),
      { initialProps: { given: { update: first, asks: true } } },
    );
    const kept = result.current;
    rerender({ given: { update: latest, asks: true } });
    expect(result.current).toBe(kept);
    expect(result.current.asks).toBe(true);
    result.current.update();
    expect(latest).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
  });

  it("change when a value other than a handler does", () => {
    const update = vi.fn();
    const { result, rerender } = renderHook(
      ({ given }) => useSteadyMethods(given),
      { initialProps: { given: { update, asks: true } } },
    );
    const kept = result.current;
    rerender({ given: { update, asks: false } });
    expect(result.current).not.toBe(kept);
    expect(result.current.asks).toBe(false);
  });
});

describe("steady handlers with an object among them", () => {
  it("change when the object is another, though it reads the same", () => {
    const update = vi.fn();
    const columns = ["name"];
    const { result, rerender } = renderHook(
      ({ given }) => useSteadyMethods(given),
      { initialProps: { given: { update, columns } } },
    );
    const kept = result.current;
    rerender({ given: { update, columns } });
    expect(result.current).toBe(kept);
    rerender({ given: { update, columns: ["name"] } });
    expect(result.current).not.toBe(kept);
  });
});

describe("a steady value", () => {
  it("stays the same object while it reads the same, and changes when it doesn't", () => {
    const { result, rerender } = renderHook(
      ({ given }) => useSteadyValue(given),
      { initialProps: { given: { show: "both" } } },
    );
    const kept = result.current;
    rerender({ given: { show: "both" } });
    expect(result.current).toBe(kept);
    rerender({ given: { show: "live" } });
    expect(result.current).toEqual({ show: "live" });
  });
});

describe("what a page makes from its data", () => {
  it("is kept while that's the same, its handlers calling the latest, and made again once it isn't", () => {
    const make = vi.fn((handlers: { open: () => void }) => ({ ...handlers }));
    const first = vi.fn();
    const latest = vi.fn();
    const { result, rerender } = renderHook(
      ({ open, from }) => useMade({ make, handlers: { open }, from }),
      { initialProps: { open: first, from: ["a", 1] as unknown[] } },
    );
    const kept = result.current;
    rerender({ open: latest, from: ["a", 1] });
    expect(result.current).toBe(kept);
    result.current.open();
    expect(latest).toHaveBeenCalled();
    expect(first).not.toHaveBeenCalled();
    rerender({ open: latest, from: ["b", 1] });
    expect(result.current).not.toBe(kept);
  });
});
