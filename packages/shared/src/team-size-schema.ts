// SPDX-License-Identifier: Apache-2.0

// A team size as it is sent: the people a work's effort needs, with what it was worked out over, for
// its tip. Kept apart from the rule, which reads the forecast, so the allocations' schemas can hold it.

import { z } from "zod";
import { daySchema } from "./days.ts";

// The span's first and last days, and either its whole months or its working days, each worth the
// hours given after focus.
const sizeFields = {
  people: z.number(),
  first: daySchema,
  last: daySchema,
  hoursEach: z.number(),
  bufferPercent: z.number(),
};

export const teamSizeSchema = z.union([
  z.object({ ...sizeFields, months: z.number() }),
  z.object({ ...sizeFields, workingDays: z.number() }),
]);

export type TeamSize = z.infer<typeof teamSizeSchema>;

// What one end of a work's span is read from, with the cycle's name where it is a cycle's: a
// feature's Start cycle, or its Target cycle as its start too without one, an activity's Start, its
// Needed by, its project's last milestone, or its release's last cycle.
export const spanEndNameSchema = z.union([
  z.object({
    field: z.enum(["startCycle", "targetCycle", "release"]),
    cycle: z.string(),
  }),
  z.object({ field: z.enum(["startMonth", "neededBy", "project"]) }),
]);

export type SpanEndName = z.infer<typeof spanEndNameSchema>;
