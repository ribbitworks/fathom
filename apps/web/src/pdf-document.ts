// SPDX-License-Identifier: Apache-2.0

// A PDF read by pdf.js in the page, drawn one page at a time onto a canvas, kept behind this one
// boundary so the preview and its tests never reach pdf.js itself.

import workerAddress from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import jbig2Decoder from "pdfjs-dist/wasm/jbig2_nowasm_fallback.js?url";
import jpegDecoder from "pdfjs-dist/wasm/openjpeg_nowasm_fallback.js?url";

export interface PdfDocument {
  pageCount: number;
  // The first page's width over its height, the shape a page takes until it is drawn.
  firstShape: number;
  // Draws a page, counted from 1, onto the canvas, the width given in the canvas's own pixels,
  // stopping once the signal is given.
  draw: (
    page: number,
    canvas: HTMLCanvasElement,
    width: number,
    stop: AbortSignal,
  ) => Promise<void>;
  close: () => void;
}

// A PDF pdf.js can't read, damaged or locked by a password, which trying again won't change.
export class UnreadablePdf extends Error {}

const unreadable = new Set(["InvalidPDFException", "PasswordException"]);

// The folder pdf.js finds its image decoders in, by their own names: the scans' JBIG2 and fax
// images, and JPEG 2000. They are JavaScript, as WebAssembly would need the content security policy
// to allow compiling it.
export const imageDecoders = jpegDecoder.slice(
  0,
  jpegDecoder.lastIndexOf("/") + 1,
);
export const decoderFiles = [jbig2Decoder, jpegDecoder];

export async function openPdf(bytes: ArrayBuffer): Promise<PdfDocument> {
  // Loaded only once a PDF is shown, so no other page waits for it.
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = workerAddress;
  const task = pdfjs.getDocument({
    data: bytes,
    enableXfa: false,
    useWasm: false,
    wasmUrl: imageDecoders,
  });
  try {
    const document = await task.promise;
    const first = (await document.getPage(1)).getViewport({ scale: 1 });
    return {
      pageCount: document.numPages,
      firstShape: first.width / first.height,
      draw: async (number, canvas, width, stop) => {
        const page = await document.getPage(number);
        // A page let go while it was being fetched is never drawn.
        stop.throwIfAborted();
        const natural = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: width / natural.width });
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const drawing = page.render({ canvas, viewport });
        const cancel = () => {
          drawing.cancel();
        };
        stop.addEventListener("abort", cancel);
        try {
          await drawing.promise;
        } finally {
          stop.removeEventListener("abort", cancel);
          // What pdf.js kept to draw the page goes, as the canvas keeps the picture.
          page.cleanup();
        }
      },
      close: () => {
        void task.destroy();
      },
    };
  } catch (error) {
    void task.destroy();
    throw error instanceof Error && unreadable.has(error.name)
      ? new UnreadablePdf(error.message, { cause: error })
      : error;
  }
}
