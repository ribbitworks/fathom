// SPDX-License-Identifier: Apache-2.0

// The start of a mention's message, or that it was deleted since.

import { Text } from "@mantine/core";

export function MentionStart({ start }: { start: string | null }) {
  return start === null ? (
    <Text span inherit c="dimmed">
      Message deleted
    </Text>
  ) : (
    start
  );
}
