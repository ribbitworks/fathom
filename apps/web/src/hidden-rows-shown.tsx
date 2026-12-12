// SPDX-License-Identifier: Apache-2.0

// The rows a role can't see, as a page shows them: brackets after a count, with the whole sentence
// as their tip, and a dimmed note at the foot of Metrics.

import { Text } from "@mantine/core";
import { hiddenRowWords } from "./hidden-rows.ts";
import { Tipped } from "./table-tips.tsx";

// Nothing when none is hidden.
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

export function NotCountedNote({ hidden }: { hidden: number | undefined }) {
  const words = hiddenRowWords(hidden);
  return (
    words !== undefined && (
      <Text fz="xs" c="dimmed" mt="xs">
        {words.notCounted}
      </Text>
    )
  );
}
