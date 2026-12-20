// SPDX-License-Identifier: Apache-2.0

// The foot of a form that adds or fills a record, and how the form keeps focus while it saves.

import { Button, Group } from "@mantine/core";
import {
  type FocusEvent,
  type MouseEvent,
  useLayoutEffect,
  useRef,
} from "react";
import { focusLeft } from "./focus.ts";
import { checkTyped, useAfterUpdate } from "./new-form-enter.ts";

type FormPress = "act" | "cancel";

// What pressing the form's action or Cancel does, or Enter in a field, which acts as the action: run
// once the form is drawn again, so it acts on the values as saved.
export const useFormPress = (act: () => void, cancel: () => void) =>
  useAfterUpdate((chosen: FormPress) => {
    if (chosen === "act") act();
    else cancel();
  });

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
  press: ReturnType<typeof useFormPress>;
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
// from it to the page. Once the form can be used again, as when the save fails or is refused about no
// field it shows, focus goes back where it last was in the form, unless it has gone elsewhere
// meanwhile, so a keyboard user keeps their place. A refusal about a field puts focus in it after.
export function useFocusKeptWhileSaving(saving: boolean) {
  const last = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const kept = last.current;
    if (!saving && kept?.isConnected === true && focusLeft()) kept.focus();
  }, [saving]);
  return {
    onFocus: ({ target }: FocusEvent<HTMLElement>) => {
      last.current = target;
    },
  };
}
