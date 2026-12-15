// SPDX-License-Identifier: Apache-2.0

// A field's count of characters against its limit, and a text box that shows it.

import type { TextInputProps } from "@mantine/core";
import type { Ref } from "react";
import { ClearableInput } from "./clearable-input.tsx";
import { pageClasses } from "./page-styles.ts";

// How close to a field's limit its count of characters appears.
const nearLimit = 5;

export const countShown = (length: number, maximum: number) =>
  length >= maximum - nearLimit;

// The room a count takes beside its field, in pixels: each character of the count at its 12px
// figures of equal width, the longer of the two numbers on both sides of the slash, with a little to
// spare, so the field's text never runs under it.
const countCharacter = 7;
const countSpare = 4;
export const countRoom = (length: number, maximum: number) => {
  const digits = Math.max(String(length).length, String(maximum).length);
  return (digits * 2 + 1) * countCharacter + countSpare;
};

// The count of characters, shown only near the limit, and in red over it.
export function Count({
  length,
  maximum,
}: {
  length: number;
  maximum: number;
}) {
  if (!countShown(length, maximum)) return null;
  return (
    <span
      className={length > maximum ? pageClasses.countOver : pageClasses.count}
    >
      {length}/{maximum}
    </span>
  );
}

// A text box with its count of characters, as they will be saved, without spaces at either end, and
// the × that empties it.
export function CountedInput({
  value,
  maximum,
  label,
  optional = false,
  onValue,
  ...props
}: Omit<
  TextInputProps,
  "value" | "label" | "onChange" | "rightSection" | "rightSectionWidth"
> & {
  value: string;
  maximum: number;
  label: string;
  optional?: boolean;
  // The text as typed, or emptied by the ×.
  onValue: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
}) {
  const length = value.trim().length;
  return (
    <ClearableInput
      {...props}
      label={
        optional ? (
          <>
            {label} <span className={pageClasses.optional}>(optional)</span>
          </>
        ) : (
          label
        )
      }
      value={value}
      clearLabel={`Clear ${label}`}
      onChange={(event) => {
        onValue(event.currentTarget.value);
      }}
      onClear={() => {
        onValue("");
      }}
      beside={
        countShown(length, maximum) ? (
          <Count length={length} maximum={maximum} />
        ) : undefined
      }
      besideWidth={countRoom(length, maximum)}
    />
  );
}
