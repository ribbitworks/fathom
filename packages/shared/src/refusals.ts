// SPDX-License-Identifier: Apache-2.0

// The answer of every refusal: words marked worded are written for users and shown as they are; any
// other is named by its status alone and never shown. A route that declares a refusal's answer uses
// this, since the server drops whatever a declared answer does not name.

import { z } from "zod";

// A refusal of one of several rows asked for together, such as records added at once: its place
// among them, why, and the field it is about where there is one.
const rowRefusalSchema = z.object({
  row: z.number().int().nonnegative(),
  error: z.string(),
  field: z.string().optional(),
});

export type RowRefusal = z.infer<typeof rowRefusalSchema>;

export const refusalSchema = z.object({
  error: z.string(),
  worded: z.literal(true).optional(),
  field: z.string().optional(),
  // Every row refused, where several were asked for together; the refusal's own words are the first's.
  refusals: z.array(rowRefusalSchema).optional(),
});

export type Refusal = z.infer<typeof refusalSchema>;
