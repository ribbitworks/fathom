// SPDX-License-Identifier: Apache-2.0

// A fictional mention for the tests, numbered so each has its own message, record, writer, words and
// day of December 2026.

import type { Mention } from "@fathom/shared";

export const fictionalMention = (
  number: number,
  rest: Partial<Mention> = {},
): Mention => ({
  messageId: `30000000-0000-4000-8000-${String(number).padStart(12, "0")}`,
  kind: "feature",
  recordId: `40000000-0000-4000-8000-${String(number).padStart(12, "0")}`,
  keyNumber: number,
  recordName: `Fictional Feature ${String(number)}`,
  authorName: `Fictional Writer ${String(number)}`,
  start: `Fictional message ${String(number)}`,
  mentionedAt: `2026-12-${String(number).padStart(2, "0")}T17:00:00.000Z`,
  isNew: false,
  ...rest,
});
