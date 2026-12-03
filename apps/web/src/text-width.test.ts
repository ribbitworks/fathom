// SPDX-License-Identifier: Apache-2.0

// Tests for how wide timeline labels are drawn.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const loaded = (module: typeof import("./text-width.ts")) => module;

describe("how wide text is drawn", () => {
  it("is measured as the browser draws it, so wide scripts fit", async () => {
    const { widthOf } = loaded(await import("./text-width.ts"));
    const measuring = {
      font: "",
      measureText: (text: string) => ({
        width: text.length * (/[ㄱ-힝]/u.test(text) ? 12 : 6),
      }),
    };
    expect(widthOf("김민준", measuring)).toBe(36);
    expect(widthOf("Start", measuring)).toBe(30);
  });

  it("counts about seven pixels a character where nothing can measure it", async () => {
    vi.stubGlobal("OffscreenCanvas", undefined);
    const { textWidth } = loaded(await import("./text-width.ts"));
    expect(textWidth("Start")).toBe(35);
  });

  it("counts a table's text by its characters where nothing can measure it", async () => {
    vi.stubGlobal("OffscreenCanvas", undefined);
    const { textChars } = loaded(await import("./text-width.ts"));
    expect(textChars("Start")).toBe(5);
  });

  it("names the app's font at the weight and size given", async () => {
    const { fontOf } = loaded(await import("./text-width.ts"));
    expect(fontOf(500, 12)).toMatch(/^500 12px "IBM Plex Sans"/u);
  });

  it("has no canvas to measure with where the browser has none, or gives no context", async () => {
    const { measuringContext } = loaded(await import("./text-width.ts"));
    vi.stubGlobal("OffscreenCanvas", undefined);
    expect(measuringContext()).toBeUndefined();
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return null;
        }
      },
    );
    expect(measuringContext()).toBeUndefined();
  });
});

describe("measuring each text", () => {
  const measureText = vi.fn((text: string) => ({ width: text.length * 6 }));
  const fonts: string[] = [];
  const fontsStatus = { status: "loading" };

  beforeEach(() => {
    measureText.mockClear();
    measureText.mockImplementation((text: string) => ({
      width: text.length * 6,
    }));
    fonts.length = 0;
    vi.stubGlobal(
      "OffscreenCanvas",
      class {
        getContext() {
          return {
            set font(value: string) {
              fonts.push(value);
            },
            measureText,
          };
        }
      },
    );
    // jsdom's fonts never say they have loaded, so whether they have is given here.
    Object.defineProperty(document.fonts, "status", {
      get: () => fontsStatus.status,
      configurable: true,
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(document.fonts, "status");
  });

  it("measures at the weight drawn, and again until the page's fonts have loaded", async () => {
    fontsStatus.status = "loading";
    const { textWidth } = loaded(await import("./text-width.ts"));
    expect([textWidth("Start", 500), textWidth("Start", 500)]).toEqual([
      30, 30,
    ]);
    expect(measureText).toHaveBeenCalledTimes(2);
    expect(fonts[0]).toMatch(/^500 12px /u);
  });

  it("measures at three quarters of the page's font size, as a larger browser font sets it", async () => {
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      fontSize: "20px",
    } as CSSStyleDeclaration);
    const { textWidth } = loaded(await import("./text-width.ts"));
    textWidth("Start");
    expect(fonts[0]).toMatch(/^400 15px /u);
    vi.restoreAllMocks();
  });

  it("counts text in the app's characters, as wide as a 0, from any size", async () => {
    measureText.mockImplementation((text: string) => ({
      width: text === "0" ? 60 : text.length * 45,
    }));
    const { textChars } = loaded(await import("./text-width.ts"));
    expect(textChars("Start")).toBe(3.75);
    expect(fonts[0]).toMatch(/^400 100px "IBM Plex Sans"/u);
    textChars("Moved", 500);
    expect(fonts.some((font) => font.startsWith("500 100px "))).toBe(true);
  });

  it("measures each text once the page's fonts have loaded", async () => {
    fontsStatus.status = "loaded";
    const { textWidth } = loaded(await import("./text-width.ts"));
    expect([textWidth("Start"), textWidth("Start")]).toEqual([30, 30]);
    expect(measureText).toHaveBeenCalledTimes(1);
  });
});

describe("whether a table's fonts are loading", () => {
  const simulated = Object.getOwnPropertyDescriptor(document, "fonts") ?? {};
  const fontsThat = (loaded: boolean) => {
    const load = vi.fn((font: string) => Promise.resolve([font]));
    Object.defineProperty(document, "fonts", {
      value: { check: () => loaded, load },
      configurable: true,
    });
    return load;
  };

  afterEach(() => {
    Object.defineProperty(document, "fonts", simulated);
  });

  it("loads a cell's weight and a box's while either has yet to", async () => {
    const load = fontsThat(false);
    const { charsFontsLoading } = loaded(await import("./text-width.ts"));
    await charsFontsLoading();
    expect(
      load.mock.calls.map(([font]) => font.split(" ", 2).join(" ")),
    ).toEqual(["400 100px", "500 100px"]);
  });

  it("counts a font that can't be fetched as loaded, as the page draws its stand-in", async () => {
    fontsThat(false).mockRejectedValue(new DOMException("", "NetworkError"));
    const { charsFontsLoading } = loaded(await import("./text-width.ts"));
    await expect(charsFontsLoading()).resolves.toBeDefined();
  });

  it("waits for none once they have loaded, or where the browser can't say", async () => {
    fontsThat(true);
    const { charsFontsLoading } = loaded(await import("./text-width.ts"));
    expect(charsFontsLoading()).toBeUndefined();
    Object.defineProperty(document, "fonts", { value: {}, configurable: true });
    expect(charsFontsLoading()).toBeUndefined();
  });
});
