// SPDX-License-Identifier: Apache-2.0

// Words naming something new to the reader, semibold in the link colour, with what is new read
// aloud after them.

import { Text, VisuallyHidden } from "@mantine/core";
import type { ReactNode } from "react";
import classes from "./new-words.module.css";

export function NewWords({
  isNew,
  heard,
  children,
}: {
  isNew: boolean;
  // What is new, as read aloud after the words, such as ", 2 new".
  heard: string;
  children: ReactNode;
}) {
  return isNew ? (
    <Text span inherit className={classes.fresh}>
      {children}
      <VisuallyHidden>{heard}</VisuallyHidden>
    </Text>
  ) : (
    <Text span inherit>
      {children}
    </Text>
  );
}
