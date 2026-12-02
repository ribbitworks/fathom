// SPDX-License-Identifier: Apache-2.0

// Tests of a page heading's tabs: a tabbed heading marked, with its tabs in a box of their own.

import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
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
});
