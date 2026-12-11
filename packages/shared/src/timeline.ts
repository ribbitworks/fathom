// SPDX-License-Identifier: Apache-2.0

// A person's timeline: the days something about them changed, or will, each with its changes in the
// order a day lists them.

import { z } from "zod";
import { heldColumnValuesSchema } from "./column-values.ts";
import { daySchema } from "./days.ts";
import { draftStateSchema } from "./drafts.ts";

// What a change is about, in the order a day lists them.
export const timelineFieldSchema = z.enum([
  "filled",
  "start",
  "position",
  "manager",
  "hasReports",
  "column",
  "featureTeams",
  "leads",
  "reports",
  "members",
  "end",
]);

export type TimelineField = z.infer<typeof timelineFieldSchema>;

// A record a change names: a planned hire filled, a manager, a report, a member or a feature team.
export const timelineRecordSchema = z.object({
  id: z.string(),
  name: z.string(),
  // A planned hire's key number, which its link opens it by.
  keyNumber: z.number().int().optional(),
});

export type TimelineRecord = z.infer<typeof timelineRecordSchema>;

// A change's value: a record, such as a manager or a position, Yes or No for a box, or null for none,
// such as no manager.
const timelineValueSchema = z
  .union([timelineRecordSchema, z.boolean()])
  .nullable();

export type TimelineValue = z.infer<typeof timelineValueSchema>;

// One change: a value that becomes another, a first value, a part of a list added or removed, or
// Start or End alone.
export const timelineChangeSchema = z.object({
  field: timelineFieldSchema,
  value: timelineValueSchema.optional(),
  // What it was before; absent for a first value or a list's part.
  was: timelineValueSchema.optional(),
  part: z.enum(["added", "removed"]).optional(),
  // How many others the same change was made for that day, such as a reorganization's.
  others: z.number().int().min(1).optional(),
  // The feature team a member joined or left.
  team: timelineRecordSchema.optional(),
  // The added column whose value changed, with the value and what it was in a record's shape, each
  // null for none.
  column: timelineRecordSchema.optional(),
  columnValue: heldColumnValuesSchema.nullable().optional(),
  columnWas: heldColumnValuesSchema.nullable().optional(),
  // The person's draft that makes the change, or takes it away, as the reader sees the draft.
  draft: z
    .object({
      state: draftStateSchema,
      // Whether the draft holds the reader's own changes, not yet published.
      unpublished: z.boolean(),
      removed: z.literal(true).optional(),
    })
    .optional(),
});

export type TimelineChange = z.infer<typeof timelineChangeSchema>;

export const timelineDaySchema = z.object({
  day: daySchema,
  changes: z.array(timelineChangeSchema).min(1),
});

export type TimelineDay = z.infer<typeof timelineDaySchema>;

// A person's days, earliest first.
export const timelineSchema = z.object({ days: z.array(timelineDaySchema) });

export type Timeline = z.infer<typeof timelineSchema>;

// The next day a timeline, earliest first, changes after the day shown, if any.
export const nextChangeDay = <Day extends Pick<TimelineDay, "day">>(
  days: readonly Day[],
  shown: string,
): Day | undefined => days.find(({ day }) => day > shown);
