// SPDX-License-Identifier: Apache-2.0

// Finding records to link in a note or a message, by what was typed after #: the start of a key,
// such as FEATURE-1, or the start of a word of a record's name, among the records the writer may
// link, read once.

import { z } from "zod";
import { type DiscussedKind, discussedKindSchema } from "./discussions.ts";
import { mentionLimits } from "./mentions.ts";
import { keyNumberSchema } from "./record-keys.ts";
import { startsAWord } from "./search.ts";
import { byName } from "./text.ts";

export const mostFoundRecords = mentionLimits.offered;

const recordToLinkSchema = z.object({
  kind: discussedKindSchema,
  keyNumber: keyNumberSchema,
  name: z.string(),
});

export type RecordToLink = z.infer<typeof recordToLinkSchema>;

export const recordsToLinkSchema = z.object({
  records: z.array(recordToLinkSchema),
});

// What the typing finds: one kind's records by the start of their key's number, or every kind's by
// a word of their name.
type Finding = { kind: DiscussedKind; numberStart: string } | { words: string };

const keyStartPattern = /^#?([a-z]+)-([0-9]*)$/iu;

// What the typing finds, or nothing when nothing but # was typed. A key's start names one kind;
// any other typing is a name's words.
function findingOf(typed: string): Finding | undefined {
  const words = typed.trim();
  if (words === "" || words === "#") return undefined;
  const [, kindWord = "", numberStart = ""] = keyStartPattern.exec(words) ?? [];
  const kind = discussedKindSchema.safeParse(kindWord.toLowerCase());
  return kind.success ? { kind: kind.data, numberStart } : { words };
}

const isFound = (finding: Finding, record: RecordToLink): boolean =>
  "kind" in finding
    ? record.kind === finding.kind &&
      String(record.keyNumber).startsWith(finding.numberStart)
    : startsAWord(record.name, finding.words);

const foundOrder =
  (finding: Finding) =>
  (one: RecordToLink, other: RecordToLink): number =>
    "kind" in finding ? one.keyNumber - other.keyNumber : byName(one, other);

export function recordsFound(
  records: readonly RecordToLink[],
  typed: string,
): RecordToLink[] {
  const finding = findingOf(typed);
  if (finding === undefined) return [];
  return records
    .filter((record) => isFound(finding, record))
    .sort(foundOrder(finding))
    .slice(0, mostFoundRecords);
}
