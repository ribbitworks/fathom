// SPDX-License-Identifier: Apache-2.0

// Tests for a sentence's marked names set in semibold, a short one kept whole, and the names drawn
// in a turned-off control's reason, a dialog's refusal and a failure's notification.

import { named } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import type { ReactElement } from "react";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api.ts";
import { DialogActions } from "./dialog-actions.tsx";
import { NamedWords } from "./named-words.tsx";
import { notifyFailure } from "./notices.tsx";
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

  it("are set apart in a dialog's refusal", () => {
    render(
      <MantineProvider theme={testTheme}>
        <DialogActions
          error={
            new ApiError(409, `${named("Chase by")} uses ${named("Raised")}.`)
          }
          pending={false}
          label="Save"
          onCancel={() => undefined}
        />
      </MantineProvider>,
    );
    const alert = screen.getByRole("alert");
    expect(alert.textContent).toBe("Chase by uses Raised.");
    expect(alert.querySelector("strong")?.textContent).toBe("Chase by");
  });

  it("are set apart in a failure's notification", () => {
    const show = vi.spyOn(notifications, "show").mockReturnValue("shown");
    notifyFailure(`${named("Raised")} can't use itself.`);
    const [{ message }] = show.mock.calls[0] ?? [{ message: null }];
    const { container } = render(message as ReactElement);
    expect(container.textContent).toBe("Raised can't use itself.");
    expect(container.querySelector("strong")?.textContent).toBe("Raised");
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});
