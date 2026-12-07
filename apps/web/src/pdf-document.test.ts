// SPDX-License-Identifier: Apache-2.0

// Tests for reading a PDF with pdf.js: its worker and image decoders from Fathom's own files, nothing
// in it run, its pages counted and the first's shape given, each page drawn at the width asked and
// stopped when asked, a PDF that can't be read told apart, and the document let go.

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decoderFiles,
  imageDecoders,
  openPdf,
  UnreadablePdf,
} from "./pdf-document.ts";

const pdfjs = vi.hoisted(() => {
  const drawing = {
    promise: Promise.resolve(),
    cancel: vi.fn(),
  };
  const page = {
    getViewport: vi.fn(({ scale }: { scale: number }) => ({
      width: 612 * scale,
      height: 792 * scale,
    })),
    render: vi.fn(() => drawing),
    cleanup: vi.fn(),
  };
  const document = {
    numPages: 3,
    getPage: vi.fn(() => Promise.resolve(page)),
  };
  const task = {
    promise: Promise.resolve(document),
    destroy: vi.fn(() => Promise.resolve()),
  };
  return {
    page,
    drawing,
    document,
    task,
    GlobalWorkerOptions: { workerSrc: "" },
    getDocument: vi.fn(() => task),
  };
});

vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: pdfjs.GlobalWorkerOptions,
  getDocument: pdfjs.getDocument,
}));

afterEach(() => {
  vi.clearAllMocks();
  pdfjs.task.promise = Promise.resolve(pdfjs.document);
  pdfjs.drawing.promise = Promise.resolve();
});

const bytes = new TextEncoder().encode("%PDF-fictional").buffer;

// An error as pdf.js names it.
const named = (name: string) =>
  Object.assign(new Error(`Fictional ${name}`), { name });

describe("a PDF read with pdf.js", () => {
  it("loads pdf.js's worker from Fathom's own files", async () => {
    await openPdf(bytes);
    expect(pdfjs.GlobalWorkerOptions.workerSrc).toMatch(
      /^\/.*pdf\.worker\.min\.mjs/u,
    );
  });

  it("keeps both image decoders in the one folder of Fathom's files", () => {
    expect(imageDecoders).toMatch(/^\/.*\/$/u);
    expect(decoderFiles.map((file) => file.replace(imageDecoders, ""))).toEqual(
      ["jbig2_nowasm_fallback.js", "openjpeg_nowasm_fallback.js"],
    );
  });

  it("reads the bytes given, with forms and WebAssembly off, its decoders from that folder", async () => {
    await openPdf(bytes);
    expect(pdfjs.getDocument).toHaveBeenCalledWith({
      data: bytes,
      enableXfa: false,
      useWasm: false,
      wasmUrl: imageDecoders,
    });
  });

  it("counts its pages and gives the first's width over its height", async () => {
    const pdf = await openPdf(bytes);
    expect(pdf.pageCount).toBe(3);
    expect(pdf.firstShape).toBeCloseTo(612 / 792);
  });

  it("draws a page onto a canvas as wide as asked, then lets go of what pdf.js kept for it", async () => {
    const pdf = await openPdf(bytes);
    const canvas = document.createElement("canvas");
    await pdf.draw(2, canvas, 918, new AbortController().signal);
    expect(pdfjs.document.getPage).toHaveBeenLastCalledWith(2);
    expect(canvas.width).toBe(918);
    expect(canvas.height).toBe(1188);
    expect(pdfjs.page.render).toHaveBeenCalledWith({
      canvas,
      viewport: { width: 918, height: 1188 },
    });
    expect(pdfjs.page.cleanup).toHaveBeenCalledOnce();
  });

  it("stops drawing a page once asked", async () => {
    const pdf = await openPdf(bytes);
    let finish: () => void = () => undefined;
    pdfjs.drawing.promise = new Promise((resolve) => {
      finish = resolve;
    });
    const stop = new AbortController();
    const drawn = pdf.draw(
      1,
      document.createElement("canvas"),
      100,
      stop.signal,
    );
    await vi.waitFor(() => {
      expect(pdfjs.page.render).toHaveBeenCalledOnce();
    });
    stop.abort();
    expect(pdfjs.drawing.cancel).toHaveBeenCalledOnce();
    finish();
    await drawn;
    stop.abort();
    expect(pdfjs.drawing.cancel).toHaveBeenCalledOnce();
  });

  it("never draws a page let go while pdf.js was still fetching it", async () => {
    // Given a page pdf.js is still fetching
    const pdf = await openPdf(bytes);
    let fetched: (page: typeof pdfjs.page) => void = () => undefined;
    pdfjs.document.getPage.mockReturnValueOnce(
      new Promise((resolve) => {
        fetched = resolve;
      }),
    );
    const stop = new AbortController();
    const drawn = pdf.draw(
      4,
      document.createElement("canvas"),
      100,
      stop.signal,
    );

    // When it is let go, then fetched
    stop.abort();
    fetched(pdfjs.page);

    // Then nothing is drawn
    await expect(drawn).rejects.toThrow();
    expect(pdfjs.page.render).not.toHaveBeenCalled();
  });

  it("lets the document go once closed", async () => {
    (await openPdf(bytes)).close();
    expect(pdfjs.task.destroy).toHaveBeenCalledOnce();
  });

  it.each(["InvalidPDFException", "PasswordException"])(
    "says a PDF pdf.js finds a %s in can't be read, letting it go",
    async (name) => {
      pdfjs.task.promise = Promise.reject(named(name));
      await expect(openPdf(bytes)).rejects.toBeInstanceOf(UnreadablePdf);
      expect(pdfjs.task.destroy).toHaveBeenCalledOnce();
    },
  );

  it.each([
    ["another error", named("UnknownErrorException")],
    ["what isn't an error", "Worker gone"],
  ])("passes on %s, letting the document go", async (_case, failure) => {
    // pdf.js passes on what its worker answered with, which need not be an error.
    // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
    pdfjs.task.promise = Promise.reject(failure);
    await expect(openPdf(bytes)).rejects.toBe(failure);
    expect(pdfjs.task.destroy).toHaveBeenCalledOnce();
  });
});
