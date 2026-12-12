// SPDX-License-Identifier: Apache-2.0

// Whether a page waits on a read its columns need: only until its table is first drawn.

import { useState } from "react";

// Whether the page still waits on a read missing for the fields given. A table already drawn never
// waits, so gaining the first column that needs the read loses nothing being typed. The table is
// named where the page shows one of several.
export function useHeldUntilDrawn(
  fields: readonly unknown[] | undefined,
  table: string,
  missing: boolean,
): boolean {
  const [drawnTable, setDrawnTable] = useState<string>();
  const drawn = fields !== undefined && (drawnTable === table || !missing);
  const nowDrawn = drawn ? table : undefined;
  if (nowDrawn !== drawnTable) setDrawnTable(nowDrawn);
  return missing && !drawn;
}
