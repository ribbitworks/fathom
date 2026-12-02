// SPDX-License-Identifier: Apache-2.0

// Tests of a page heading's tabs: on the title's line while wide, on a line of their own once narrow.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import headerClasses from "./page-header.module.css";
import { HeadingTabs, PageHeader } from "./page-header.tsx";
import { testTheme } from "./test-support.tsx";

const tabs = (
  <HeadingTabs
    id="fictional-tabs"
    label="Fictional tabs"
    tabs={[
      { value: "first", label: "First" },
      { value: "second", label: "Second" },
    ]}
    tab="first"
    onTab={() => undefined}
  />
);

const tabbedClass = `.${String(headerClasses.tabbed)}`;

const renderHeading = (given: { tabs?: ReactNode }) => {
  render(
    <MantineProvider theme={testTheme}>
      <PageHeader title="Fictional Page" {...given} />
    </MantineProvider>,
  );
  return screen.getByRole("heading", { name: "Fictional Page" });
};

describe("a page heading's tabs", () => {
  it("marks a tabbed heading, its tabs in a box of their own beside the title", () => {
    const title = renderHeading({ tabs });
    const heading = title.closest(tabbedClass);
    expect(heading).not.toBeNull();
    expect(
      screen
        .getByRole("tablist", { name: "Fictional tabs" })
        .closest(`.${String(headerClasses.tabs)}`)?.parentElement,
    ).toBe(title.parentElement);
  });

  it("leaves a heading without tabs unmarked", () => {
    expect(renderHeading({}).closest(tabbedClass)).toBeNull();
  });

  // The simulated browser doesn't lay out the page or match media queries, so the stylesheet is
  // read.
  it("puts the tabs on a line of their own once narrow", () => {
    const stylesheet = readFileSync(
      join(import.meta.dirname, "page-header.module.css"),
      "utf8",
    );
    const narrow = /@media \(max-width: 48em\) \{([\s\S]*)\}/.exec(
      stylesheet,
    )?.[1];
    expect(narrow).toMatch(/\.heading\.tabbed\s*\{\s*flex-wrap: wrap;/);
    expect(narrow).toMatch(/\.tabbed \.start\s*\{\s*display: contents;/);
    expect(narrow).toMatch(/\.tabbed \.tabs\s*\{\s*flex-basis: 100%;/);
  });
});
