// SPDX-License-Identifier: Apache-2.0

// Tests for a note as it reads: the formats shown, letting through only what notes allow, and links.

import { colourTag } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { NoteView } from "./note-view.tsx";
import { testTheme } from "./test-support.tsx";

const teal = colourTag("teal");

// A note as it reads inside Fathom, whose links to Help pages lead to Help's addresses.
async function viewInFathom(note: string) {
  const root = createRootRoute({
    component: () => (
      <MantineProvider theme={testTheme}>
        <NoteView note={note} />
      </MantineProvider>
    ),
  });
  const page = (path: string) =>
    createRoute({ getParentRoute: () => root, path });
  const router = createRouter({
    routeTree: root.addChildren([
      page("/"),
      page("/help"),
      page("/help/$page"),
    ]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  render(<RouterProvider router={router} />);
  await screen.findAllByRole("link");
}

const view = (note: string) =>
  render(
    <MantineProvider theme={testTheme}>
      <NoteView note={note} />
    </MantineProvider>,
  ).container;

describe("a note as it reads", () => {
  it("keeps the formatting of a link's text", () => {
    const shown = view("[**Bold** site](https://example.com/)");
    expect(
      screen.getByRole("link", { name: "Bold site" }).querySelector("strong"),
    ).not.toBeNull();
    expect(shown.querySelectorAll("a")).toHaveLength(1);
  });

  it("shows each format notes allow", () => {
    const shown = view(
      `**Bold** _italic_ ~~struck~~ \`code\` [Site](https://example.com/) ${teal}teal</span>\n\n- One\n\n1. First`,
    );
    expect(
      [
        ...shown.querySelectorAll("strong, em, del, code, a, span, ul, ol, li"),
      ].map((element) => element.tagName.toLowerCase()),
    ).toEqual([
      "strong",
      "em",
      "del",
      "code",
      "a",
      "span",
      "ul",
      "li",
      "ol",
      "li",
    ]);
    const link = screen.getByRole("link", { name: "Site" });
    expect([link.getAttribute("target"), link.getAttribute("rel")]).toEqual([
      "_blank",
      "noopener noreferrer",
    ]);
    expect(shown.querySelector("span")?.getAttribute("style")).toBe(
      "color: var(--mantine-color-teal-text);",
    );
  });

  it("shows a numbered list counting from 1, in plain numbers", () => {
    const list = view("1. One\n2. Two").querySelector("ol");
    expect(list?.getAttributeNames()).toEqual([]);
  });

  it.each([
    ["<script>alert(1)</script>\n\nAfter", "script"],
    ["<img src=x onerror=alert(1)>", "img"],
    ["![Picture](https://example.com/a.png)", "img"],
    ["Some <mark>marked</mark> text", "mark"],
    ["#### Deep", "h4"],
    [
      '<input type="text" value="typed">',
      'input:not([type="checkbox"][disabled])',
    ],
    ['<iframe src="https://example.com/"></iframe>', "iframe"],
  ])("never puts %j on the screen as %s", (note, tag) => {
    expect(view(note).querySelector(tag)).toBeNull();
  });

  it("shows headings three levels deep, and checkboxes that only show whether they are ticked", () => {
    const shown = view(
      "# One\n\n## Two\n\n### Three\n\n- [ ] Open\n- [x] Done",
    );
    expect(
      [...shown.querySelectorAll("h1, h2, h3")].map(
        (heading) => heading.textContent,
      ),
    ).toEqual(["One", "Two", "Three"]);
    const boxes = screen.getAllByRole<HTMLInputElement>("checkbox");
    expect(boxes.map((box) => [box.checked, box.disabled])).toEqual([
      [false, true],
      [true, true],
    ]);
  });

  it("shows a link that only repeats its address as the host", () => {
    view(
      "<https://www.example.com/news> and [example.com/news](https://example.com/news)",
    );
    expect(screen.getAllByRole("link").map((link) => link.textContent)).toEqual(
      ["example.com", "example.com"],
    );
  });

  it("links only to web addresses and Help pages", async () => {
    await viewInFathom(
      '[Lists](lists.md) [Choices](lists.md#add-choices) [Up](../help/lists.md) [Caps](Lists.md) <a href="lists.md">raw</a> [lists.md](lists.md) [site](https://example.com/)',
    );
    expect(
      [...document.querySelectorAll("a")].map((link) => [
        link.textContent,
        link.getAttribute("href"),
        link.getAttribute("target"),
      ]),
    ).toEqual([
      ["Lists", "/help/lists", null],
      ["Choices", "/help/lists#add-choices", null],
      ["Up", null, "_blank"],
      ["Caps", null, "_blank"],
      ["raw", "/help/lists", null],
      ["Lists", "/help/lists", null],
      ["site", "https://example.com/", "_blank"],
    ]);
  });

  it("never links anywhere else", () => {
    view(
      '[Run](javascript:alert(1)) and <a href="javascript:alert(1)">this</a> [here](/api/session) [there](//example.test/) [site](https://example.com/)',
    );
    expect(
      [...document.querySelectorAll("a")].map((link) =>
        link.getAttribute("href"),
      ),
    ).toEqual([null, null, null, null, "https://example.com/"]);
  });

  it("shows a note whose HTML holds broken characters", () => {
    const shown = view('<strong title="\udc00\udc00">Budget</strong>');
    expect(shown.querySelector("strong")?.textContent).toBe("Budget");
  });

  it("shows a colour off the palette, or a style of its own, without it", () => {
    const shown = view(
      'Some <span data-colour="sea">sea</span> and <span style="color: red">red</span>',
    );
    expect(
      [...shown.querySelectorAll("span")].map((span) =>
        span.getAttribute("style"),
      ),
    ).toEqual([null, null]);
  });
});
