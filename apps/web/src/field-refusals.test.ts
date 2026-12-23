// SPDX-License-Identifier: Apache-2.0

// Tests for a dialog's refused fields: a server refusal of one goes under it with focus in it, in the
// dialog's own form, and any other refusal stays at the dialog's foot.

import type { BaseSyntheticEvent } from "react";
import { renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api.ts";
import { focusFirstRefused, useFieldRefusals } from "./field-refusals.ts";

const taken = "Another account has that email address.";

// The refusals of a dialog's fields, given its form, as a dialog's form takes their ref.
function refusalsOf<Field extends string>(
  fields: readonly Field[],
  setError: Parameters<typeof useFieldRefusals<Field>>[1],
  form: HTMLFormElement | null,
) {
  const refusals = renderHook(() => useFieldRefusals(fields, setError)).result
    .current;
  refusals.formRef(form);
  return refusals;
}

// A dialog's form with an email field, marked refused as react-hook-form marks it.
function dialogForm(): HTMLFormElement {
  const dialog = document.createElement("div");
  dialog.setAttribute("role", "dialog");
  const form = document.createElement("form");
  const email = document.createElement("input");
  email.name = "email";
  email.setAttribute("aria-invalid", "true");
  form.append(email);
  dialog.append(form);
  return form;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("a dialog's refused fields", () => {
  it("focuses the refused field in its own form, though a panel shown as a dialog comes first", async () => {
    // Given a narrow window's details panel, a dialog too, before the dialog with the form
    const panel = dialogForm();
    const form = dialogForm();
    document.body.append(
      panel.parentElement ?? panel,
      form.parentElement ?? form,
    );
    const setError = vi.fn();
    const refusals = refusalsOf(["name", "email"], setError, form);

    // When the server refuses the email address
    refusals.refuse(new ApiError(409, taken, { field: "email" }));

    // Then the reason is under the field, and focus is in the dialog's field, not the panel's
    expect(setError).toHaveBeenCalledWith(
      "email",
      { type: "server", message: taken },
      { shouldFocus: false },
    );
    await vi.waitFor(() => {
      expect(document.activeElement).toBe(form.elements.namedItem("email"));
    });
  });

  it("leaves a refusal of no field it holds at the dialog's foot", () => {
    const setError = vi.fn();
    const refusals = refusalsOf(["name"], setError, null);
    const failure = new ApiError(409, "Refused", { field: "roleIds" });

    refusals.refuse(failure);

    expect(setError).not.toHaveBeenCalled();
    expect(refusals.footFailure(failure)).toBe(failure);
    expect(refusals.footFailure(null)).toBeNull();
  });

  it("puts a refused field's reason under it while its form is gone", () => {
    const setError = vi.fn();
    const refusals = refusalsOf(["name"], setError, null);
    const failure = new ApiError(409, "Refused", { field: "name" });

    refusals.refuse(failure);

    expect(setError).toHaveBeenCalledOnce();
    expect(refusals.footFailure(failure)).toBeNull();
  });
});

describe("focus on the first field refused", () => {
  it("goes to the form submitted", async () => {
    const form = dialogForm();
    document.body.append(form.parentElement ?? form);

    focusFirstRefused(undefined, {
      target: form,
    } as unknown as BaseSyntheticEvent);

    await vi.waitFor(() => {
      expect(document.activeElement).toBe(form.elements.namedItem("email"));
    });
  });

  it("does nothing with no form submitted", () => {
    const before = document.activeElement;
    focusFirstRefused(undefined);
    expect(document.activeElement).toBe(before);
  });
});
