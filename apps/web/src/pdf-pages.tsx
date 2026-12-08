// SPDX-License-Identifier: Apache-2.0

// A PDF's pages in a preview, read from the file's download address and drawn by pdf.js.

import { Loader } from "@mantine/core";
import {
  type CSSProperties,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import { type FilePlace, fileAddress, getFile } from "./api.ts";
import classes from "./file-preview.module.css";
import { openPdf, type PdfDocument, UnreadablePdf } from "./pdf-document.ts";
import { usePageSettled } from "./saves-settled.ts";
import { sidePanelScroll } from "./side-panel.tsx";

// How far past the pages' box a page is drawn, and kept: a screen above and below.
const drawnNear = "100% 0px";

// How long the pages' box keeps its width, in milliseconds, before the pages are drawn to it, so
// dragging the panel's edge draws them once, not at every step.
const widthSettles = 200;

// Why the pages can't be shown: the file wasn't read, or pdf.js can't read it.
export type PdfProblem = "not-read" | "unreadable";

export function PdfPages({
  place,
  onFailed,
}: {
  place: FilePlace;
  onFailed: (problem: PdfProblem) => void;
}) {
  const settled = usePageSettled();
  const [document, setDocument] = useState<PdfDocument>();
  // The box the pages scroll in, and its width, which each page is drawn to fit.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(0);
  const read = useEffectEvent(() => getFile(place));
  const fail = useEffectEvent(onFailed);
  const address = fileAddress(place);
  useEffect(() => {
    if (!settled) return;
    const closed = new AbortController();
    void (async () => {
      try {
        const opened = await openPdf(await (await read()).arrayBuffer());
        if (closed.signal.aborted) opened.close();
        else setDocument(opened);
      } catch (error) {
        if (!closed.signal.aborted) {
          fail(error instanceof UnreadablePdf ? "unreadable" : "not-read");
        }
      }
    })();
    return () => {
      closed.abort();
      setDocument(undefined);
    };
  }, [address, settled]);
  // Closed in the commit that lets its pages go, as a page drawing on a closed PDF fails.
  useEffect(() => () => document?.close(), [document]);
  useEffect(() => {
    if (scroller === null) return;
    let settling: number | undefined;
    const measured = new ResizeObserver(() => {
      window.clearTimeout(settling);
      settling = window.setTimeout(() => {
        setWidth(scroller.clientWidth);
      }, widthSettles);
    });
    measured.observe(scroller);
    return () => {
      window.clearTimeout(settling);
      measured.disconnect();
    };
  }, [scroller]);
  if (document === undefined) {
    return <Loader size="sm" role="status" aria-label="Loading" />;
  }
  return (
    // Focus here lets the arrow keys scroll the pages.
    <div
      ref={setScroller}
      className={[sidePanelScroll, classes.pages].join(" ")}
      role="group"
      aria-label="Pages"
      tabIndex={0}
    >
      {scroller !== null &&
        Array.from({ length: document.pageCount }, (_, index) => (
          <PdfPage
            key={index}
            document={document}
            number={index + 1}
            scroller={scroller}
            width={width}
            onFailed={() => {
              onFailed("not-read");
            }}
          />
        ))}
    </div>
  );
}

function PdfPage({
  document,
  number,
  scroller,
  width,
  onFailed,
}: {
  document: PdfDocument;
  number: number;
  scroller: HTMLElement;
  // The pages' settled width, so a page near view is drawn again as it changes.
  width: number;
  onFailed: () => void;
}) {
  const [target, setTarget] = useState<HTMLCanvasElement | null>(null);
  // The page's own width over its height, once drawn, which it keeps once let go.
  const [shape, setShape] = useState<number>();
  const [drawn, setDrawn] = useState(false);
  // The page's drawing, while it is near view, which letting it go stops.
  const drawing = useRef<AbortController>(undefined);
  // The drawing under way, which the next waits for, as pdf.js draws onto a canvas once at a time.
  const last = useRef<Promise<unknown>>(Promise.resolve());
  const fail = useEffectEvent(onFailed);
  const draw = useEffectEvent((canvas: HTMLCanvasElement) => {
    const stop = new AbortController();
    drawing.current = stop;
    last.current = last.current
      .then(async () => {
        if (stop.signal.aborted) return;
        await document.draw(
          number,
          canvas,
          canvas.clientWidth * window.devicePixelRatio,
          stop.signal,
        );
        // A page let go as it drew stays let go.
        stop.signal.throwIfAborted();
        setShape(canvas.width / canvas.height);
        setDrawn(true);
      })
      .catch(() => {
        if (!stop.signal.aborted) fail();
      });
  });
  const letGo = useEffectEvent((canvas: HTMLCanvasElement) => {
    drawing.current?.abort();
    drawing.current = undefined;
    canvas.width = 0;
    canvas.height = 0;
    setDrawn(false);
  });
  useEffect(() => {
    if (target === null) return;
    const watching = new IntersectionObserver(
      (entries) => {
        const near = entries.some(({ isIntersecting }) => isIntersecting);
        if (near && drawing.current === undefined) draw(target);
        if (!near && drawing.current !== undefined) letGo(target);
      },
      { root: scroller, rootMargin: drawnNear },
    );
    watching.observe(target);
    return () => {
      drawing.current?.abort();
      drawing.current = undefined;
      watching.disconnect();
    };
  }, [target, document, number, scroller]);
  // A page near view is drawn again to the pages' new width.
  useEffect(() => {
    if (target === null || drawing.current === undefined) return;
    drawing.current.abort();
    draw(target);
  }, [target, width]);
  return (
    <canvas
      ref={setTarget}
      role="img"
      aria-label={`Page ${String(number)} of ${String(document.pageCount)}`}
      className={classes.page}
      style={
        drawn
          ? undefined
          : ({
              "--page-shape": shape ?? document.firstShape,
            } as CSSProperties)
      }
    />
  );
}
