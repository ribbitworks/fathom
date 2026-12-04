// SPDX-License-Identifier: Apache-2.0

// The form of a dialog that takes a record's values in added columns beside its own fields. Enter,
// and the main button, act on the value being typed as it was left.

import { Stack } from "@mantine/core";
import { type ReactNode, useRef } from "react";
import type { AddedFields } from "./added-fields.tsx";
import classes from "./dialog-form.module.css";
import { focusRefusedSoon } from "./focus.ts";
import { checkTyped, NewFormEnter, useAfterUpdate } from "./new-form-enter.ts";
import { tablePageClasses } from "./page-styles.ts";

// For the modal holding the form, so its buttons stay in view while its fields scroll.
export const dialogFormModal = {
  content: String(classes.content),
  body: String(classes.body),
};

export function DialogForm({
  added,
  saving,
  refused,
  onTried,
  onSave,
  actions,
  children,
}: {
  added: AddedFields;
  // While its change is saved, and once it has been, as the dialog closes, when Enter in a field must
  // not send it again.
  saving: boolean;
  // Whether any of the dialog's own fields is refused, so takes focus before an added column's.
  refused: boolean;
  // Called as saving is tried, so the fields name what is wrong.
  onTried: () => void;
  onSave: () => void;
  actions: ReactNode;
  children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const section = useRef<HTMLDivElement>(null);
  const save = useAfterUpdate(() => {
    // Enter in an added field comes here even while the main button is turned off.
    if (saving || added.turnedOff !== undefined || added.unfinished()) return;
    onTried();
    const addedRefused = added.refuses(!refused);
    if (refused) focusRefusedSoon(form.current as HTMLFormElement);
    else if (!addedRefused) onSave();
  });
  const press = () => {
    save(undefined);
  };
  return (
    <NewFormEnter value={press}>
      <form
        ref={form}
        className={classes.form}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          // A link's own form, drawn elsewhere, still reaches this one.
          if (event.target !== event.currentTarget) return;
          // The dialog's own fields keep what is typed, and leaving one for a moment would open its list.
          if (section.current?.contains(document.activeElement) === true) {
            checkTyped();
          }
          press();
        }}
      >
        <Stack
          gap="md"
          className={[tablePageClasses.scrollBars, classes.fields].join(" ")}
        >
          {children}
          {added.section && <div ref={section}>{added.section}</div>}
        </Stack>
        <Stack
          gap="md"
          // Pressing a button leaves focus in the field typed in, as leaving it can move the button.
          onMouseDown={(event) => {
            event.preventDefault();
          }}
        >
          {actions}
        </Stack>
      </form>
    </NewFormEnter>
  );
}
