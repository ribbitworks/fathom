// SPDX-License-Identifier: Apache-2.0

// The answer of every refusal: words marked worded are written for users and shown as they are; any
// other is named by its status alone and never shown. A route that declares a refusal's answer uses
// this, since the server drops whatever a declared answer does not name.

import { z } from "zod";

export const refusalSchema = z.object({
  error: z.string(),
  worded: z.literal(true).optional(),
  field: z.string().optional(),
});

export type Refusal = z.infer<typeof refusalSchema>;
