// SPDX-License-Identifier: Apache-2.0

// How many rows a role can't see, in brackets after a table's count, with the whole sentence as
// their tip.

import { hiddenRowWords } from "./hidden-rows.ts";
import { Tipped } from "./table-tips.tsx";

export function HiddenCount({ hidden }: { hidden: number | undefined }) {
  const words = hiddenRowWords(hidden);
  return (
    words !== undefined && (
      <>
        {" "}
        <Tipped tip={words.tip}>{words.count}</Tipped>
      </>
    )
  );
}
