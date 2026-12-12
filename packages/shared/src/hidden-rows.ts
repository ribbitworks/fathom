// SPDX-License-Identifier: Apache-2.0

// How many rows of a table a role can't see, which any table's read may send beside its rows, so
// the page can say so: never the rows themselves. Left out when none is hidden.

import { z } from "zod";

export const hiddenRowsShape = {
  hiddenRows: z.number().int().positive().optional(),
};

// The count to send: none when nothing is hidden.
export const hiddenRowsOf = (hidden: number): { hiddenRows?: number } =>
  hidden > 0 ? { hiddenRows: hidden } : {};
