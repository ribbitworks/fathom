// SPDX-License-Identifier: Apache-2.0

// Asking for the names of the records keys in a page's notes and messages name, all in one request.

import { z } from "zod";
import {
  keyKindSchema,
  parseRecordKey,
  type RecordKeyOf,
} from "./record-keys.ts";

// Enough for every key on a page or panel; a page holding more asks again for the rest.
export const mostNamedKeys = 200;

// Longer than any key, so a long string is refused before it is read.
const keyLength = 40;

export const namedRecordsRequestSchema = z.object({
  keys: z
    .array(
      z
        .string()
        .max(keyLength)
        .transform((text, context): RecordKeyOf => {
          const key = parseRecordKey(text);
          if (key !== undefined) return key;
          context.addIssue({ code: "custom", message: "Not a key" });
          return z.NEVER;
        }),
    )
    .max(mostNamedKeys, {
      error: `Ask for at most ${String(mostNamedKeys)} keys at once.`,
    }),
});

export type NamedRecordsRequest = z.input<typeof namedRecordsRequestSchema>;

// A record's kind, from its key alone, and its name only where the reader is shown the record, so a
// record not shown, one removed and a key naming nothing are answered alike.
export const namedKeySchema = z.object({
  key: z.string(),
  kind: keyKindSchema,
  name: z.string().optional(),
});

export type NamedKey = z.infer<typeof namedKeySchema>;

export const namedRecordsSchema = z.object({
  records: z.array(namedKeySchema),
});

export type NamedRecords = z.infer<typeof namedRecordsSchema>;
