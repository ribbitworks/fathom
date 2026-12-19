// SPDX-License-Identifier: Apache-2.0

// The fields a details panel or New form types a value in: plain text and dates, and lengths with
// their unit beside them.

import { capitalized, type Typing } from "@fathom/shared";
import { type ComponentProps, useContext, useState } from "react";
import { type EditorProps, startingText } from "./cell-kinds.tsx";
import { ClearableInput } from "./clearable-input.tsx";
import { composingWord } from "./composing.ts";
import {
  chooseLengthUnit,
  lengthText,
  lengthUnit,
  splitLength,
  type TypedLength,
  typeLength,
  unitsOffered,
} from "./duration-cells.ts";
import { NewFormEnter } from "./new-form-enter.ts";
import { UnitField } from "./unit-field.tsx";
import {
  asText,
  type CellValue,
  type ColumnUnit,
  fieldLabel,
} from "./table-view.ts";
import { typeIn } from "./type-in.ts";

// A panel's field for a value typed in place, which Enter or leaving it saves and Esc leaves as it
// was, with an × to empty it. It names its own problem, which Mantine ties to the field.
export function ValueField({
  id,
  label,
  clearLabel,
  hint,
  problem,
  text,
  maxLength,
  asTyped,
  onText,
  onEnter,
  onCancel,
  onLeave,
}: {
  id: string;
  label: string;
  clearLabel: string;
  hint?: string | undefined;
  problem?: string | undefined;
  text: string;
  maxLength?: number | undefined;
  asTyped?: ((typing: Typing) => Typing) | undefined;
  onText: (text: string) => void;
  onEnter: () => void;
  // What Esc does; with nothing, Esc is left to the panel, which closes.
  onCancel?: (() => void) | undefined;
  onLeave?: (() => void) | undefined;
}) {
  return (
    <ClearableInput
      id={id}
      size="sm"
      aria-label={label}
      clearLabel={clearLabel}
      placeholder={hint}
      maxLength={maxLength}
      onClear={() => {
        onText("");
      }}
      error={problem}
      value={text}
      autoComplete="off"
      onChange={(event) => {
        const box = event.currentTarget;
        onText(asTyped === undefined ? box.value : typeIn(box, asTyped, text));
      }}
      onKeyDown={(event) => {
        if (composingWord(event)) return;
        if (event.key === "Escape" && onCancel !== undefined) {
          event.preventDefault();
          onCancel();
        } else if (event.key === "Enter") {
          event.preventDefault();
          onEnter();
        }
      }}
      onBlur={onLeave}
    />
  );
}

// Editing text or a date in its row's field. A column that offers units has their menu beside it.
export function TextEditor({
  id,
  column,
  value,
  problem,
  hint,
  asTyped,
  units,
  onUnit,
  onDone,
  onCancel,
  alwaysOpen = false,
  refusedValue,
}: EditorProps & {
  // A New form's field, open from the start, with no earlier value for Esc to put back, so Esc
  // closes the form instead, and Enter, once the value is saved, does the form's own action.
  alwaysOpen?: boolean;
  refusedValue?: CellValue | undefined;
  hint?: string | undefined;
  asTyped?: ((typing: Typing) => Typing) | undefined;
  // In a form or panel, for a column that offers units: the units, and how to enter it in one.
  units?: readonly ColumnUnit[] | undefined;
  onUnit?: ((unit: string) => void) | undefined;
}) {
  // Text and dates are held as text. A number shown to fewer places than it holds opens as shown,
  // and, left so, keeps the value.
  const opened = startingText(column, value as string);
  // Until something is typed, the field follows the value, so choosing another unit shows the same
  // value in it rather than reading the number shown in the new unit.
  const [typed, setTyped] = useState<string>();
  const text = typed ?? opened;
  const given = (entered: string) => (entered === opened ? value : entered);
  const choosesUnit =
    units !== undefined && units.length > 1 && onUnit !== undefined;
  const { unit } = column;
  return (
    <TypedField
      id={id}
      column={column}
      problem={problem}
      hint={hint}
      asTyped={asTyped}
      text={text}
      value={given(text)}
      changed={text !== opened}
      menu={
        unit === undefined || !choosesUnit
          ? undefined
          : {
              unit: unit.key,
              // Their labels are the column menu's, too long to leave the number room.
              units: units.map(({ key, name }) => ({
                value: key,
                label: capitalized(name),
              })),
              onUnit,
            }
      }
      onText={setTyped}
      onDone={onDone}
      onCancel={onCancel}
      alwaysOpen={alwaysOpen}
      refusedValue={refusedValue}
    />
  );
}

// Editing a length in its row's field: its amount, with its unit in a menu beside it.
export function LengthEditor({
  column,
  value,
  ...props
}: Omit<TypedFieldProps, "text" | "value" | "changed" | "menu" | "onText"> &
  Pick<EditorProps, "value">) {
  const [typed, setTyped] = useState<TypedLength>();
  const length = typed ?? splitLength(asText(value), lengthUnit(column));
  const given = lengthText(length);
  return (
    <TypedField
      {...props}
      // Named without the unit the table shows, as the menu may hold another.
      column={{ ...column, unit: undefined }}
      text={length.text}
      value={given}
      changed={given !== value}
      menu={{
        unit: length.unit,
        units: unitsOffered,
        onUnit: (unit) => {
          setTyped(chooseLengthUnit(length, unit));
        },
      }}
      onText={(text) => {
        setTyped(typeLength(text, length.unit));
      }}
    />
  );
}

type TypedFieldProps = Pick<
  EditorProps,
  "id" | "column" | "problem" | "onDone" | "onCancel"
> & {
  hint?: string | undefined;
  asTyped?: ((typing: Typing) => Typing) | undefined;
  alwaysOpen?: boolean;
  // The value last refused, where Esc may leave the form with it.
  refusedValue?: CellValue | undefined;
  text: string;
  // The value what is typed gives, and whether that differs from the one the field opened with.
  value: CellValue;
  changed: boolean;
  menu:
    | Pick<ComponentProps<typeof UnitField>, "unit" | "units" | "onUnit">
    | undefined;
  onText: (text: string) => void;
};

// A value's field in its row, with any menu of units beside it.
function TypedField({
  id,
  column,
  problem,
  hint,
  asTyped,
  text,
  value,
  changed,
  menu,
  onText,
  onDone,
  onCancel,
  alwaysOpen = false,
  refusedValue,
}: TypedFieldProps) {
  const formAction = useContext(NewFormEnter);
  const leave = () => {
    onDone(value, "leave");
  };
  // In a New form, with nothing typed to keep, Esc goes to the form, which closes; with something
  // typed, Esc first keeps it in the form, so closing it asks before discarding it.
  const keeps = changed && value !== refusedValue;
  const cancel = alwaysOpen ? (keeps ? leave : undefined) : onCancel;
  const field = (
    <ValueField
      id={id}
      label={fieldLabel(column)}
      clearLabel={`Clear ${column.label}`}
      hint={hint}
      problem={problem}
      text={text}
      asTyped={asTyped}
      onText={onText}
      onEnter={() => {
        onDone(value, "enter");
        if (alwaysOpen) formAction?.();
      }}
      onCancel={cancel}
      // With a menu of units beside it, the field is left only once neither has focus.
      onLeave={menu === undefined ? leave : undefined}
    />
  );
  if (menu === undefined) return field;
  return (
    <UnitField
      {...menu}
      field={field}
      label={column.label}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) leave();
      }}
      onKeyDown={(event) => {
        // The field handles its own keys; Esc in the menu of units cancels as it does.
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          !composingWord(event) &&
          cancel !== undefined
        ) {
          event.preventDefault();
          cancel();
        }
      }}
    />
  );
}
