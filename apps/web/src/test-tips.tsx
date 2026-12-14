// SPDX-License-Identifier: Apache-2.0

// Reading a tooltip in tests: hovering an element and reading the tip it shows, or failing with what
// was on screen when none opens.

import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { expect } from "vitest";
import { tipAttribute } from "./table-tips.tsx";

const nameLength = 60;

// An element as a failure message names it: its accessible name, or the start of its text, else its
// tag with the tip it offers.
function describeElement(element: Element | null): string {
  if (element === null) return "nothing";
  if (element === document.body || element === document.documentElement)
    return "the page";
  const labelledBy = element.getAttribute("aria-labelledby");
  const name = (
    element.getAttribute("aria-label") ??
    (labelledBy === null
      ? undefined
      : document.getElementById(labelledBy)?.textContent) ??
    element.textContent
  ).trim();
  if (name !== "") return name.slice(0, nameLength);
  const tip = element.getAttribute(tipAttribute);
  return `${element.tagName.toLowerCase()}${tip === null ? "" : ` with the tip ${tip}`}`;
}

// Why no tooltip opened, naming what was on screen, since a tip can be lost to the element being
// drawn again or to focus moving, which a timeout alone doesn't tell apart.
const noTooltip = (element: HTMLElement, timedOut: Error) =>
  new Error(
    [
      `No tooltip opened over "${describeElement(element)}", which is ${element.isConnected ? "still on the page" : "no longer on the page"}.`,
      `Focus is on "${describeElement(document.activeElement)}".`,
      `Dialogs open: ${screen.queryAllByRole("dialog").map(describeElement).join(", ") || "none"}.`,
      timedOut.message,
    ].join("\n"),
  );

// The tooltip shown while the pointer is over an element, read once it opens and closed again.
export async function tipOn(element: HTMLElement): Promise<string | null> {
  await userEvent.hover(element);
  const tooltip = await screen.findByRole(
    "tooltip",
    {},
    { onTimeout: (timedOut) => noTooltip(element, timedOut) },
  );
  const tip = tooltip.textContent;
  await userEvent.unhover(element);
  await waitFor(() => {
    expect(screen.queryByRole("tooltip")).toBeNull();
  });
  return tip;
}
