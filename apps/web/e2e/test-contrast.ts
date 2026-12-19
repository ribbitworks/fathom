// SPDX-License-Identifier: Apache-2.0

// How well a part of an element stands out from what is behind it, as WCAG measures contrast, for
// the UI tests of what must stay readable.

import type { Locator, Page } from "@playwright/test";

type Colour = [number, number, number];
// A part of an element whose colour is measured: its words, its edge, its outline, which is drawn
// outside it so its own fill isn't behind it, or the words a field shows while empty.
type Part = "color" | "border-top-color" | "outline-color" | "placeholder";

// Marks an element so the page's own code, given as text, can find it once.
export const markMeasured = (element: Locator) =>
  element.evaluate(
    (node: { setAttribute: (name: string, value: string) => void }) => {
      node.setAttribute("data-measured", "");
    },
  );

// The colour a part of an element is drawn in, and the colour behind it, as the page shows them: each
// background from the page's root down to the element painted over the one before, so a faint tint
// over a panel counts as the panel shows it, then the background of any element drawn over them
// that isn't one of its own, such as a segmented control's fill. Only background colours count, not
// a tint painted as a gradient, such as a drafted column's, so what is measured must not sit on one.
// The page's code is text, as the UI tests have no types for the browser's own objects.
const drawnColours = async (element: Locator, part: Part, over?: Locator) => {
  await over?.evaluate(
    (node: { setAttribute: (name: string, value: string) => void }) => {
      node.setAttribute("data-measured-over", "");
    },
  );
  await markMeasured(element);
  return element.page().evaluate<{ drawn: Colour; behind: Colour }>(`(() => {
    const node = document.querySelector("[data-measured]");
    node.removeAttribute("data-measured");
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const painted = (colours) => {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, 1, 1);
      for (const colour of colours) {
        context.fillStyle = colour;
        context.fillRect(0, 0, 1, 1);
      }
      return [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
    };
    const backgrounds = [];
    for (let at = ${part === "outline-color" ? "node.parentElement" : "node"}; at !== null; at = at.parentElement)
      backgrounds.unshift(getComputedStyle(at).backgroundColor);
    const fill = document.querySelector("[data-measured-over]");
    if (fill !== null) {
      fill.removeAttribute("data-measured-over");
      backgrounds.push(getComputedStyle(fill).backgroundColor);
    }
    return {
      drawn: painted([...backgrounds, ${part === "placeholder" ? 'getComputedStyle(node, "::placeholder").color' : `getComputedStyle(node).getPropertyValue("${part}")`}]),
      behind: painted(backgrounds),
    };
  })()`);
};

// WCAG's relative luminance of a colour.
const luminance = (colour: Colour) => {
  const [red, green, blue] = colour.map((channel) => {
    const share = channel / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as Colour;
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const ratio = (drawn: Colour, behind: Colour) => {
  const [lighter, darker] = [luminance(drawn), luminance(behind)].sort(
    (first, second) => second - first,
  ) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
};

export const contrastOf = async (
  element: Locator,
  part: Part,
  over?: Locator,
) => {
  const { drawn, behind } = await drawnColours(element, part, over);
  return ratio(drawn, behind);
};

// One of the theme's colours, given as CSS, such as "var(--mantine-color-error)", as the page in its
// current scheme computes it.
export const themeColour = (page: Page, colour: string) =>
  page.evaluate<string>(`(() => {
    const probe = document.createElement("span");
    probe.style.color = ${JSON.stringify(colour)};
    document.body.append(probe);
    const computed = getComputedStyle(probe).color;
    probe.remove();
    return computed;
  })()`);
