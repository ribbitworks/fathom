// SPDX-License-Identifier: Apache-2.0

// The foot of a form that adds or fills a record, and how the form keeps focus while it saves.

import { Button, Group } from "@mantine/core";
import { type MouseEvent, useEffect, useLayoutEffect, useRef } from "react";
import { focusLeft } from "./focus.ts";
import { checkTyped } from "./new-form-enter.ts";

export type FormPress = "act" | "cancel";

const keepFocus = (event: MouseEvent) => {
  event.preventDefault();
};

// Cancel and the form's action, such as Add or Fill. Each acts once the field being typed in is left,
// and checked, so it acts on its value as given. Pressing either leaves focus where it is, since
// leaving the field can show or take away the reason under it, which would move the button from
// under the pointer before the click.
export function FormActions({
  action,
  saving,
  press,
}: {
  action: string;
  saving: boolean;
  // Given the button pressed, run once the form is drawn again, as useAfterUpdate does.
  press: (chosen: FormPress) => void;
}) {
  const leavingFor =
    (chosen: FormPress) => (event: MouseEvent<HTMLButtonElement>) => {
      checkTyped(event.currentTarget);
      press(chosen);
    };
  return (
    <Group justify="flex-end" gap="xs">
      <Button
        variant="default"
        onMouseDown={keepFocus}
        onClick={leavingFor("cancel")}
        disabled={saving}
      >
        Cancel
      </Button>
      <Button
        onMouseDown={keepFocus}
        onClick={leavingFor("act")}
        loading={saving}
      >
        {action}
      </Button>
    </Group>
  );
}

// For the part of a form made inert while it saves, so nothing in it is used twice, which takes focus
// from it to the page. Once the form can be used again, as when the save is refused, focus goes back
// where it last was in the form, unless it has gone elsewhere meanwhile, so a keyboard user keeps
// their place.
export function useFocusKeptWhileSaving<Element extends HTMLElement>(
  saving: boolean,
) {
  const form = useRef<Element>(null);
  const last = useRef<HTMLElement>(null);
  useEffect(() => {
    const element = form.current;
    if (element === null) return;
    const note = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement) last.current = target;
    };
    element.addEventListener("focusin", note);
    return () => {
      element.removeEventListener("focusin", note);
    };
  }, []);
  useLayoutEffect(() => {
    const kept = last.current;
    if (!saving && kept?.isConnected === true && focusLeft()) kept.focus();
  }, [saving]);
  return form;
}
