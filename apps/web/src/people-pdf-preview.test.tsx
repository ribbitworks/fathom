// SPDX-License-Identifier: Apache-2.0

// Tests for a PDF's preview, opened from a person's details on People beside them, as an image's
// opens: its pages read from the file's download address once the page's changes have saved, drawn
// one under another as each nears view and let go far from it, each named by its place, kept in the
// address, and saying so when the file can't be read, or pdf.js can't read it.

import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openPdf, type PdfDocument, UnreadablePdf } from "./pdf-document.ts";
import {
  columnEditor,
  peopleHolding,
  personWith,
} from "./test-people-columns.tsx";
import { openAt, s1 } from "./test-people-page.tsx";
import { positions } from "./test-support.tsx";
import { type Watched, watchingPages } from "./test-pdf-pages.ts";

vi.mock("./pdf-document.ts", async (actual) => ({
  ...(await actual<typeof import("./pdf-document.ts")>()),
  openPdf: vi.fn(),
}));

const documents = {
  id: "f1",
  keyNumber: 1,
  name: "Documents",
  type: "files",
  listId: null,
  visibility: "general",
  multiple: true,
  required: false,
};
const survey = {
  id: "0b5f6a3e-8d0c-4f2a-9a51-3c7e2b1d4f60",
  name: "site-survey.pdf",
  type: "pdf",
  size: 2048,
};
const surveyAddress = `/api/files/person/p1/f1/${survey.id}`;
const surveyBytes = "%PDF-fictional";

let pages: Watched;

beforeEach(() => {
  pages = watchingPages();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(openPdf).mockReset();
});

// A PDF of the pages given, each drawn 600 by 400 canvas pixels unless the test draws otherwise.
function pdfOf(
  pageCount: number,
  draw: PdfDocument["draw"] = (_number, canvas) => {
    canvas.width = 600;
    canvas.height = 400;
    return Promise.resolve();
  },
) {
  const document = {
    pageCount,
    firstShape: 0.75,
    draw: vi.fn(draw),
    close: vi.fn(),
  };
  vi.mocked(openPdf).mockResolvedValue(document);
  return document;
}

function open(at = "/people?open=p1", more: Parameters<typeof openAt>[1] = {}) {
  return openAt(at, {
    "GET /api/session": columnEditor,
    "GET /api/people": peopleHolding(
      [personWith("p1", "Avery Fictional", "files", { f1: [survey] })],
      [documents],
    ),
    "GET /api/lists": () => Response.json({ lists: [positions] }),
    [`GET ${surveyAddress}`]: () => new Response(surveyBytes),
    ...more,
  });
}

const details = () => screen.findByRole("region", { name: "Avery Fictional" });
const preview = () => screen.findByRole("region", { name: survey.name });
const cantLoad = `Fathom could not load ${survey.name}.`;

async function openPreview(more?: Parameters<typeof openAt>[1]) {
  const opened = await open(undefined, more);
  await userEvent.click(
    await within(await details()).findByRole("button", { name: survey.name }),
  );
  return { ...opened, panel: await preview() };
}

const page = (panel: HTMLElement, name: string) =>
  within(panel).findByRole("img", { name });

describe("a PDF's preview", () => {
  it("opens beside the details from the file's name, with focus on its title", async () => {
    pdfOf(1);
    const { panel } = await openPreview();
    expect(await details()).toBeDefined();
    await waitFor(() => {
      expect(document.activeElement).toBe(
        within(panel).getByRole("heading", { name: survey.name }),
      );
    });
  });

  it("says it is loading until the PDF is read", async () => {
    // Given a PDF pdf.js is still reading
    let read: (pdf: PdfDocument) => void = () => undefined;
    vi.mocked(openPdf).mockReturnValue(
      new Promise((resolve) => {
        read = resolve;
      }),
    );

    // When its preview opens, then it is read
    const { panel } = await openPreview();
    expect(
      await within(panel).findByRole("status", { name: "Loading" }),
    ).toBeDefined();
    read({ pageCount: 1, firstShape: 1, draw: vi.fn(), close: vi.fn() });

    // Then its pages take Loading's place
    await page(panel, "Page 1 of 1");
    expect(within(panel).queryByRole("status", { name: "Loading" })).toBeNull();
  });

  it("reads the file from its download address", async () => {
    pdfOf(1);
    await openPreview();
    await waitFor(() => {
      expect(openPdf).toHaveBeenCalledOnce();
    });
    const [bytes] = vi.mocked(openPdf).mock.calls[0] ?? [];
    expect(new TextDecoder().decode(bytes)).toBe(surveyBytes);
  });

  it("reads the file only once a change the page is saving has saved", async () => {
    // Given a change to Avery that the server has yet to answer
    pdfOf(1);
    let answer: () => void = () => undefined;
    const { fetch } = await open(undefined, {
      "POST /api/files/f1": () =>
        Response.json(
          { ...survey, id: "7c1e9d24-5a3b-4e8f-b2d6-91f0a4c3e5b7" },
          { status: 201 },
        ),
      "PATCH /api/people/p1": () =>
        new Promise<Response>((resolve) => {
          answer = () => {
            resolve(Response.json({ changeSetId: s1 }));
          };
        }),
    });
    await userEvent.upload(
      await within(await details()).findByLabelText("Add files to Documents"),
      new File(["%PDF-"], "plan.pdf", { type: "application/pdf" }),
    );
    await waitFor(() => {
      expect(fetch.mock.calls.map(([url]) => url)).toContain("/api/people/p1");
    });

    // When the PDF's preview opens meanwhile
    await userEvent.click(
      within(await details()).getByRole("button", { name: survey.name }),
    );
    await preview();

    // Then the file is read only once the change is saved
    const reads = () =>
      fetch.mock.calls.filter(([url]) => url === surveyAddress).length;
    expect(reads()).toBe(0);
    answer();
    await waitFor(() => {
      expect(reads()).toBe(1);
    });
  });

  it("names each page by its place, in a box the keyboard can reach", async () => {
    pdfOf(2);
    const { panel } = await openPreview();
    const box = await within(panel).findByRole("group", { name: "Pages" });
    expect(box.tabIndex).toBe(0);
    await page(panel, "Page 2 of 2");
    expect(
      within(box)
        .getAllByRole("img")
        .map((each) => each.getAttribute("aria-label")),
    ).toEqual(["Page 1 of 2", "Page 2 of 2"]);
  });

  it("draws a page only once it nears the box's view, as wide as the page", async () => {
    const pdf = pdfOf(2);
    vi.stubGlobal("devicePixelRatio", 2);
    const { panel } = await openPreview();
    const second = await page(panel, "Page 2 of 2");
    Object.defineProperty(second, "clientWidth", { value: 400 });
    expect(pages.options(second)).toEqual({
      root: within(panel).getByRole("group", { name: "Pages" }),
      rootMargin: "100% 0px",
    });
    pages.near(second, false);
    expect(pdf.draw).not.toHaveBeenCalled();
    pages.near(second, true);
    await waitFor(() => {
      expect(pdf.draw).toHaveBeenCalledWith(2, second, 800, expect.anything());
    });
    expect(pdf.draw).toHaveBeenCalledOnce();
  });

  it("takes the first page's shape until drawn, and its own once let go far from view", async () => {
    pdfOf(1);
    const { panel } = await openPreview();
    const first = await page(panel, "Page 1 of 1");
    expect(first.style.getPropertyValue("--page-shape")).toBe("0.75");
    pages.near(first, true);
    await waitFor(() => {
      expect(first.style.getPropertyValue("--page-shape")).toBe("");
    });
    pages.near(first, false);
    await waitFor(() => {
      expect(first.style.getPropertyValue("--page-shape")).toBe("1.5");
    });
    expect((first as HTMLCanvasElement).width).toBe(0);
  });

  it("draws a page let go again as it nears view", async () => {
    const pdf = pdfOf(1);
    const { panel } = await openPreview();
    const first = await page(panel, "Page 1 of 1");
    pages.near(first, true);
    await waitFor(() => {
      expect(pdf.draw).toHaveBeenCalledOnce();
    });
    pages.near(first, false);
    pages.near(first, true);
    await waitFor(() => {
      expect(pdf.draw).toHaveBeenCalledTimes(2);
    });
  });

  it("draws the pages in view again once, as the box's width settles", async () => {
    // Given a page drawn
    const pdf = pdfOf(2);
    const { panel } = await openPreview();
    const first = await page(panel, "Page 1 of 2");
    pages.near(first, true);
    await waitFor(() => {
      expect(pdf.draw).toHaveBeenCalledOnce();
    });

    // When the box changes width in several steps
    const box = within(panel).getByRole("group", { name: "Pages" });
    for (const width of [500, 510, 520]) {
      Object.defineProperty(box, "clientWidth", {
        value: width,
        configurable: true,
      });
      pages.resized(box);
    }

    // Then the page in view is drawn once more, and the page out of view not at all
    await waitFor(() => {
      expect(pdf.draw).toHaveBeenCalledTimes(2);
    });
    expect(pdf.draw.mock.calls.map(([number]) => number)).toEqual([1, 1]);
  });

  it("lets the PDF go once closed", async () => {
    const pdf = pdfOf(1);
    const { panel } = await openPreview();
    await page(panel, "Page 1 of 1");
    await userEvent.click(
      within(panel).getByRole("button", { name: "Close preview" }),
    );
    await waitFor(() => {
      expect(pdf.close).toHaveBeenCalledOnce();
    });
  });

  it("opens again from the address, as after a reload", async () => {
    pdfOf(1);
    await open(`/people?open=p1&file=${survey.id}.p1`);
    expect(await page(await preview(), "Page 1 of 1")).toBeDefined();
  });

  it("says when the file can't be read, and tries again", async () => {
    pdfOf(1);
    let answer = () => new Response("gone", { status: 404 });
    const { panel } = await openPreview({
      [`GET ${surveyAddress}`]: () => answer(),
    });
    expect(await within(panel).findByText(cantLoad)).toBeDefined();
    answer = () => new Response(surveyBytes);
    await userEvent.click(
      within(panel).getByRole("button", { name: "Try again" }),
    );
    expect(await page(panel, "Page 1 of 1")).toBeDefined();
  });

  it("says a PDF pdf.js can't read can't be shown, with Download and no Try again", async () => {
    vi.mocked(openPdf).mockRejectedValue(new UnreadablePdf("Password"));
    const { panel } = await openPreview();
    expect((await within(panel).findByRole("status")).textContent).toBe(
      "Can't be shown here.",
    );
    expect(
      within(panel).queryByRole("button", { name: "Try again" }),
    ).toBeNull();
    expect(
      within(panel).getByRole("button", { name: "Download" }),
    ).toBeDefined();
  });

  it("says when pdf.js fails to read the file for another reason", async () => {
    vi.mocked(openPdf).mockRejectedValue(new Error("Worker failed"));
    const { panel } = await openPreview();
    expect(await within(panel).findByText(cantLoad)).toBeDefined();
  });

  it("says when a page can't be drawn", async () => {
    pdfOf(1, () => Promise.reject(new Error("Bad page")));
    const { panel } = await openPreview();
    pages.near(await page(panel, "Page 1 of 1"), true);
    expect(await within(panel).findByText(cantLoad)).toBeDefined();
  });
});
