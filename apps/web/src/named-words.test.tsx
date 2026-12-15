// SPDX-License-Identifier: Apache-2.0

// Tests for a sentence's marked names set in semibold, a short one kept whole, and the names drawn
// in a turned-off control's reason, a dialog's refusal and a failure's notification.

import { named } from "@fathom/shared";
import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { act, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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

  it("are set apart in a failure's notification", async () => {
    render(
      <MantineProvider theme={testTheme}>
        <Notifications />
      </MantineProvider>,
    );
    act(() => {
      notifyFailure(`${named("Raised")} can't use itself.`);
    });
    const notice = await screen.findByRole("alert");
    expect(notice.textContent).toContain("Raised can't use itself.");
    expect(notice.querySelector("strong")?.textContent).toBe("Raised");
  });
});
