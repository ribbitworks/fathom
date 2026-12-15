// SPDX-License-Identifier: Apache-2.0

// A sentence with the names marked in it, such as a column's in a refusal, set in semibold in the
// sentence's own colour, as a change in words sets its field.

import { namesIn } from "@fathom/shared";
import { describeProblem } from "./api.ts";
import { changeWordClasses } from "./page-styles.ts";

// The longest field's name or value kept whole on one line, such as a few days' names, which read
// wrongly split; a longer one, such as a description, wraps as the words around it do.
const wholeLength = 30;

export const kept = (words: string, className: string | undefined) =>
  [
    className,
    words.length > wholeLength ? "" : changeWordClasses.phraseWhole,
  ].join(" ");

export function NamedWords({ words }: { words: string }) {
  // The parts never change order, so their place names them.
  return namesIn(words).map((part, index) =>
    typeof part === "string" ? (
      part
    ) : (
      <strong key={index} className={kept(part.name, changeWordClasses.named)}>
        {part.name}
      </strong>
    ),
  );
}

// A failed request's words, the server's refusal with its names set apart, or the fallback.
export function Problem({
  error,
  fallback,
}: {
  error: unknown;
  fallback: string;
}) {
  return <NamedWords words={describeProblem(error, fallback)} />;
}
