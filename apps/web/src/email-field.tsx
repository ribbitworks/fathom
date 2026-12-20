// SPDX-License-Identifier: Apache-2.0

// The field for an email address, with its refusal, wherever one is typed.

import { TextInput, type TextInputProps } from "@mantine/core";
import { type Ref } from "react";

export const emailNeeded = "Email address needed, such as name@example.com";

export function EmailField({
  refused,
  reason = emailNeeded,
  ...field
}: Omit<TextInputProps, "label" | "type" | "error"> & {
  refused: boolean;
  // Why it is refused, where it isn't for want of an address, such as one another account has.
  reason?: string | undefined;
  ref?: Ref<HTMLInputElement>;
}) {
  return (
    <TextInput
      label="Email address"
      type="email"
      error={refused && reason}
      {...field}
    />
  );
}
