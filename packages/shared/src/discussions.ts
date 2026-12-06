// SPDX-License-Identifier: Apache-2.0

// Discussions on records: who reads one, the class its messages are kept in, what a message and a
// day's messages may hold, and the shapes of their requests and answers.

import { z } from "zod";
import type { Tier } from "./access.ts";
import {
  type ClassAccess,
  type DataClasses,
  seesField,
  seesHiringPlan,
} from "./data-classes.ts";
import type { DraftKind } from "./drafts.ts";
import { type PageRecordKind, pageRecordKindSchema } from "./files.ts";
import { noteProblem } from "./notes.ts";
import { changeSetIdSchema } from "./people.ts";

// Every kind a shared page shows has a discussion; a private page's row, read by its maker alone,
// has none.
export const discussedKindSchema = pageRecordKindSchema;

export type DiscussedKind = PageRecordKind;

// The record type the change history records each kind's changes under.
export const discussedRecordTypes: Record<DiscussedKind, DraftKind> = {
  person: "person",
  hire: "planned-hire",
  feature: "feature",
  activity: "activity",
  project: "project",
  proposal: "proposal",
  customer: "customer",
  milestone: "milestone",
  release: "release",
  schedule: "release-stream",
};

export const discussionLimits = {
  // Messages read at once, from the newest or around one.
  page: 100,
  // Posts, edits and deletions an account makes in a day.
  day: 1000,
} as const;

// Whether a role reads a kind's discussions, once it is shown the record: a person's and a planned
// hire's need the class Person discussions are kept in, and a hire's the hiring plan too.
const readsKind: Record<DiscussedKind, (access: ClassAccess) => boolean> = {
  feature: () => true,
  activity: () => true,
  project: () => true,
  proposal: () => true,
  customer: () => true,
  milestone: () => true,
  release: () => true,
  schedule: () => true,
  person: (access) => seesField(access, "personDiscussions"),
  hire: (access) =>
    seesField(access, "personDiscussions") && seesHiringPlan(access),
};

export const readsDiscussionsOf = (
  access: ClassAccess,
  kind: DiscussedKind,
): boolean =>
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  readsKind[kind](access);

// The class a discussion's messages are kept in: a person's and a planned hire's in Person
// discussions' class, the plan's records' in General.
const classOfKind: Record<DiscussedKind, (dataClasses: DataClasses) => Tier> = {
  feature: () => "general",
  activity: () => "general",
  project: () => "general",
  proposal: () => "general",
  customer: () => "general",
  milestone: () => "general",
  release: () => "general",
  schedule: () => "general",
  person: (dataClasses) => dataClasses.personDiscussions,
  hire: (dataClasses) => dataClasses.personDiscussions,
};

export const discussionClass = (
  dataClasses: DataClasses,
  kind: DiscussedKind,
): Tier =>
  // The kind is always one of the fixed kinds.
  // eslint-disable-next-line security/detect-object-injection
  classOfKind[kind](dataClasses);

export const messageNeeded = "Message needed";

// Why a message can't be posted as written, as a note's words are checked, or undefined when it can.
export const messageProblem = (body: string): string | undefined =>
  body.trim() === "" ? messageNeeded : noteProblem(body, "message");

export const tooManyMessagesToday = "Too many messages today";

// Why one more change to messages is refused, after the given number made today, or undefined.
export const dayLimitProblem = (madeToday: number): string | undefined =>
  madeToday >= discussionLimits.day ? tooManyMessagesToday : undefined;

export const messageSchema = z.object({
  id: z.uuid(),
  authorName: z.string(),
  own: z.boolean(),
  postedAt: z.iso.datetime({ offset: true }),
  editedAt: z.iso.datetime({ offset: true }).nullable(),
  // Null once deleted.
  body: z.string().nullable(),
  // Whether someone else posted it since the reader last read the discussion.
  isNew: z.boolean(),
});

export type Message = z.infer<typeof messageSchema>;

// A page of a discussion, oldest first, and whether older or newer messages lie beyond it.
export const discussionSchema = z.object({
  messages: z.array(messageSchema),
  olderBefore: z.boolean(),
  newerAfter: z.boolean(),
});

export type Discussion = z.infer<typeof discussionSchema>;

// A post's answer: the newest page, which ends with it, and its change set, for Undo.
export const postedSchema = discussionSchema.extend({
  changeSetId: changeSetIdSchema,
});

export type Posted = z.infer<typeof postedSchema>;

export const messageRequestSchema = z.object({
  body: z.string(),
});

export type MessageRequest = z.infer<typeof messageRequestSchema>;

// Marks a discussion read up to the newest message the reader was shown.
export const readUpToSchema = z.object({ messageId: z.uuid() });

export type ReadUpTo = z.infer<typeof readUpToSchema>;

// How many messages each record of a kind with any has, and how many of them are new.
export const messageCountsSchema = z.object({
  counts: z.array(
    z.object({
      id: z.uuid(),
      messages: z.number().int(),
      new: z.number().int(),
    }),
  ),
});

export type MessageCounts = z.infer<typeof messageCountsSchema>;
