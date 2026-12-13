// SPDX-License-Identifier: Apache-2.0

// How both history pages show their entries, so they look alike.

import { Group, Text, VisuallyHidden } from "@mantine/core";
import type { ReactNode } from "react";
import { formatMoment } from "./day-formats.ts";
import { pageClasses } from "./page-styles.ts";
import { FactBox } from "./status-mark.tsx";

export function EntryList({ children }: { children: ReactNode }) {
  return <ul className={pageClasses.entries}>{children}</ul>;
}

// One entry: when it happened, with its year, and its words.
export function EntryRow({
  at,
  children,
}: {
  at: string;
  children: ReactNode;
}) {
  return (
    <Group
      component="li"
      gap="md"
      wrap="nowrap"
      align="flex-start"
      px="md"
      py="sm"
      className={pageClasses.entry}
    >
      <Text
        component="time"
        dateTime={at}
        fz="sm"
        c="dimmed"
        className={pageClasses.entryTime}
      >
        {formatMoment(at)}
      </Text>
      <div className={pageClasses.entryWords}>{children}</div>
    </Group>
  );
}

// Marks an entry that needs a second look with a grey box after it, as a fact is, since a dot
// always means a draft.
export function WorthChecking() {
  return (
    <>
      <VisuallyHidden>, </VisuallyHidden>
      <FactBox>Worth checking</FactBox>
    </>
  );
}

// What else an entry says, dimmed after a colon, such as "Name from Sites to Locations".
export function EntryDetails({ children }: { children: ReactNode }) {
  return (
    <Text span inherit c="dimmed">
      : {children}
    </Text>
  );
}
