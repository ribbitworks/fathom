// SPDX-License-Identifier: Apache-2.0

// A tip giving the whole of words cut short.

import { useState } from "react";
import { useTipShown } from "./tip-shown.ts";

export function useCutTip() {
  const [words, setWords] = useState<HTMLElement | null>(null);
  const tip = useTipShown();
  return {
    // Given as the ref of the element whose words may be cut short.
    words: setWords,
    shown: tip.shown && words !== null && words.scrollWidth > words.clientWidth,
    target: tip.target,
  };
}
