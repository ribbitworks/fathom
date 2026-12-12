// SPDX-License-Identifier: Apache-2.0

// What a page says about the rows a role can't see, which the server counts for any table: in the
// count above the table, its tip, at the foot of Metrics and in the Export menu. A row hidden is
// never named, so the same words serve every reason it is.

import { count } from "./numbers.ts";

export interface HiddenRowWords {
  count: string;
  tip: string;
  notCounted: string;
  notExported: string;
}

// None when no row is hidden, so nothing is shown.
export function hiddenRowWords(
  hidden: number | undefined,
): HiddenRowWords | undefined {
  if (hidden === undefined || hidden === 0) return undefined;
  const shown = count(hidden);
  const one = hidden === 1;
  return {
    count: `(${shown} hidden)`,
    tip: one ? "1 row is hidden." : `${shown} rows are hidden.`,
    notCounted: one
      ? "1 hidden row isn't counted."
      : `${shown} hidden rows aren't counted.`,
    notExported: one
      ? "1 hidden row isn't exported."
      : `${shown} hidden rows aren't exported.`,
  };
}
