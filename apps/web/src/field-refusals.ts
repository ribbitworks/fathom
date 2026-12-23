// SPDX-License-Identifier: Apache-2.0

// A dialog's refused fields: the server's refusal of one shown under it rather than at the dialog's
// foot, and focus on the first refused in the order the dialog shows them.

import { type BaseSyntheticEvent, useCallback, useRef } from "react";
import type { ErrorOption } from "react-hook-form";
import { refusalOf } from "./api.ts";
import { focusRefusedSoon } from "./focus.ts";

// For the fields of a dialog the server may refuse, such as a name or an email address another
// account has: the ref for the dialog's form, the save's refusal handler, which puts a refusal of one under it with focus in it, as
// at the foot it would read as about the whole record, and the dialog's foot failure, any other. The
// refusal comes while the save is still running, when a dialog such as a role's has its fields
// turned off, so focus waits for the field to be turned on again.
export function useFieldRefusals<Field extends string>(
  fields: readonly Field[],
  setError: (
    name: Field,
    error: ErrorOption,
    options: { shouldFocus: boolean },
  ) => void,
) {
  const form = useRef<HTMLFormElement>(null);
  const formRef = useCallback((element: HTMLFormElement | null) => {
    form.current = element;
  }, []);
  const refusedField = (error: Error) => {
    const refusal = refusalOf(error);
    const field = fields.find((one) => one === refusal?.field);
    return refusal === undefined || field === undefined
      ? undefined
      : { field, reason: refusal.reason };
  };
  return {
    formRef,
    refuse: (error: Error) => {
      const refused = refusedField(error);
      if (refused === undefined) return;
      setError(
        refused.field,
        { type: "server", message: refused.reason },
        { shouldFocus: false },
      );
      focusRefusedSoon(form.current ?? document.body);
    },
    footFailure: (error: Error | null): Error | null =>
      error !== null && refusedField(error) !== undefined ? null : error,
  };
}

// A form's options and refusal handler that put focus on the first field refused in the order the
// dialog shows them, which focusRefusedSoon finds, rather than the first in the form's schema.
export const focusInOrder = { shouldFocusError: false } as const;

export const focusFirstRefused = (_: unknown, event?: BaseSyntheticEvent) => {
  if (event?.target instanceof HTMLFormElement) focusRefusedSoon(event.target);
};
