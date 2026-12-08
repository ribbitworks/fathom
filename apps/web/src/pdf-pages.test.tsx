// SPDX-License-Identifier: Apache-2.0

// Tests for a PDF's pages taken away while pdf.js still works on them: a PDF read after is let go,
// and a failure after says nothing.

import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FilePlace } from "./api.ts";
import { openPdf, type PdfDocument } from "./pdf-document.ts";
import { PdfPages } from "./pdf-pages.tsx";
import { type Watched, watchingPages } from "./test-pdf-pages.ts";
import { testTheme } from "./test-support.tsx";

vi.mock("./pdf-document.ts", async (actual) => ({
  ...(await actual<typeof import("./pdf-document.ts")>()),
  openPdf: vi.fn(),
}));

let pages: Watched;

beforeEach(() => {
  pages = watchingPages();
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response("%PDF-fictional"))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.mocked(openPdf).mockReset();
});

const place: FilePlace = {
  kind: "person",
  recordId: "p1",
  columnId: "f1",
  fileId: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
};

// A promise the test settles.
function later<Value>() {
  let settle: {
    resolve: (value: Value) => void;
    reject: (reason: Error) => void;
  } = { resolve: () => undefined, reject: () => undefined };
  const promise = new Promise<Value>((resolve, reject) => {
    settle = { resolve, reject };
  });
  return { promise, ...settle };
}

function renderPages() {
  const onFailed = vi.fn();
  const client = new QueryClient();
  const drawn = (shown: FilePlace) => (
    <QueryClientProvider client={client}>
      <MantineProvider theme={testTheme}>
        <PdfPages place={shown} onFailed={onFailed} />
      </MantineProvider>
    </QueryClientProvider>
  );
  const view = render(drawn(place));
  return {
    ...view,
    onFailed,
    // Shows the file from another place, so its PDF is read again.
    moveTo: (shown: FilePlace) => {
      view.rerender(drawn(shown));
    },
  };
}

const pdf = (draw: PdfDocument["draw"]) => ({
  pageCount: 1,
  firstShape: 1,
  draw,
  close: vi.fn(),
});

// Everything the pdf.js promise given sets going has run by the time this ends: what waits on it is
// queued as it settles, before what waits on this.
const settled = (promise: Promise<unknown>) => promise.catch(() => undefined);

describe("a PDF's pages taken away while pdf.js works", () => {
  it("let go of a PDF read after they were taken away", async () => {
    // Given pages whose PDF pdf.js is still reading
    const reading = later<PdfDocument>();
    vi.mocked(openPdf).mockReturnValue(reading.promise);
    const { unmount } = renderPages();
    await waitFor(() => {
      expect(openPdf).toHaveBeenCalledOnce();
    });

    // When they are taken away, then the PDF is read
    unmount();
    const read = pdf(() => Promise.resolve());
    reading.resolve(read);

    // Then the PDF is let go
    await waitFor(() => {
      expect(read.close).toHaveBeenCalledOnce();
    });
  });

  it("say nothing of a PDF that fails to read after they were taken away", async () => {
    // Given pages whose PDF pdf.js is still reading
    const reading = later<PdfDocument>();
    vi.mocked(openPdf).mockReturnValue(reading.promise);
    const { unmount, onFailed } = renderPages();
    await waitFor(() => {
      expect(openPdf).toHaveBeenCalledOnce();
    });

    // When they are taken away, then the reading fails
    unmount();
    reading.reject(new Error("Invalid PDF structure"));
    await settled(reading.promise);

    // Then nothing is said
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("say nothing of a page that fails to draw after they were taken away", async () => {
    // Given a page drawing
    const drawing = later<undefined>();
    const draw = vi.fn(() => drawing.promise);
    vi.mocked(openPdf).mockResolvedValue(pdf(draw));
    const { unmount, onFailed } = renderPages();
    pages.near(await screen.findByRole("img", { name: "Page 1 of 1" }), true);
    await waitFor(() => {
      expect(draw).toHaveBeenCalledOnce();
    });

    // When the pages are taken away, then the drawing fails
    unmount();
    drawing.reject(new Error("Bad page"));
    await settled(drawing.promise);

    // Then nothing is said
    expect(onFailed).not.toHaveBeenCalled();
  });

  it("stop a page drawing before its PDF is closed to be read again", async () => {
    // Given a page drawing
    const drawing = later<undefined>();
    const draw = vi.fn<PdfDocument["draw"]>(() => drawing.promise);
    const first = pdf(draw);
    const stoppedWhenClosed: boolean[] = [];
    first.close.mockImplementation(() => {
      stoppedWhenClosed.push(draw.mock.calls[0]?.[3].aborted ?? false);
    });
    vi.mocked(openPdf)
      .mockResolvedValueOnce(first)
      .mockReturnValueOnce(later<PdfDocument>().promise);
    const { onFailed, moveTo } = renderPages();
    pages.near(await screen.findByRole("img", { name: "Page 1 of 1" }), true);
    await waitFor(() => {
      expect(draw).toHaveBeenCalledOnce();
    });

    // When the PDF is read again, so the first is closed and its drawing fails
    moveTo({ ...place, recordId: "p2" });
    await waitFor(() => {
      expect(first.close).toHaveBeenCalledOnce();
    });
    await act(async () => {
      drawing.reject(new Error("Worker was destroyed"));
      await settled(drawing.promise);
    });

    // Then the drawing was stopped first, nothing is said, and the pages wait for the PDF read again
    expect(stoppedWhenClosed).toEqual([true]);
    expect(onFailed).not.toHaveBeenCalled();
    expect(screen.getByRole("status", { name: "Loading" })).toBeDefined();
  });

  it("keep a page let go while it drew as not drawn", async () => {
    // Given a page drawing
    const drawing = later<undefined>();
    vi.mocked(openPdf).mockResolvedValue(pdf(() => drawing.promise));
    renderPages();
    const page = await screen.findByRole("img", { name: "Page 1 of 1" });
    pages.near(page, true);

    // When it is let go, then its drawing ends
    pages.near(page, false);
    await act(async () => {
      drawing.resolve(undefined);
      await settled(drawing.promise);
    });

    // Then it keeps the shape of a page not drawn
    expect(page.style.getPropertyValue("--page-shape")).toBe("1");
  });

  it("skip a drawing let go before its turn, as the one before it still draws", async () => {
    // Given a page drawing, then let go and asked for again, so a second drawing waits its turn
    const drawing = later<undefined>();
    const draw = vi.fn<PdfDocument["draw"]>(() => drawing.promise);
    vi.mocked(openPdf).mockResolvedValue(pdf(draw));
    renderPages();
    const page = await screen.findByRole("img", { name: "Page 1 of 1" });
    pages.near(page, true);
    await waitFor(() => {
      expect(draw).toHaveBeenCalledOnce();
    });
    pages.near(page, false);
    pages.near(page, true);

    // When the page is let go again before the first drawing ends, then asked for at a new width
    pages.near(page, false);
    drawing.resolve(undefined);
    Object.defineProperty(page, "clientWidth", { value: 300 });
    pages.near(page, true);

    // Then the drawing let go never starts, and the last one does
    await waitFor(() => {
      expect(draw.mock.calls.at(-1)?.[2]).toBe(300);
    });
    expect(draw).toHaveBeenCalledTimes(2);
  });
});
