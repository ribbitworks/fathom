// SPDX-License-Identifier: Apache-2.0

// Tests for a sentence's marked names set in semibold, a short one kept whole, and the names drawn
// wherever a turned-off control's reason or a failure notice shows them.

import { named } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NamedWords } from "./named-words.tsx";
import { changeWordClasses } from "./page-styles.ts";
import { testTheme } from "./test-support.tsx";
import { ReasonedButton } from "./turned-off.tsx";

const long = "A column name long enough to wrap";

describe("a sentence's names", () => {
  it("are semibold, with the words around them plain and the marks gone", () => {
    const { container } = render(
      <NamedWords words={`${named("Chase by")} uses ${named(long)}.`} />,
    );
    expect(container.textContent).toBe(`Chase by uses ${long}.`);
    const [short, wrapping] = container.querySelectorAll("strong");
    expect(short?.textContent).toBe("Chase by");
    expect([...(short?.classList ?? [])]).toEqual([
      changeWordClasses.named,
      changeWordClasses.phraseWhole,
    ]);
    expect(wrapping?.textContent).toBe(long);
    expect([...(wrapping?.classList ?? [])]).toEqual([changeWordClasses.named]);
  });

  it("are set apart in a turned-off control's reason", () => {
    render(
      <MantineProvider theme={testTheme}>
        <ReasonedButton
          reason={`${named("Chase by")} uses ${named("Raised")}.`}
        >
          Remove column
        </ReasonedButton>
      </MantineProvider>,
    );
    const button = screen.getByRole("button", { name: "Remove column" });
    const line = document.getElementById(
      String(button.getAttribute("aria-describedby")),
    );
    expect(line?.textContent).toBe("Chase by uses Raised.");
    expect(line?.querySelector("strong")?.textContent).toBe("Chase by");
  });
});
