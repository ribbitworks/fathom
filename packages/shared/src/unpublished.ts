// SPDX-License-Identifier: Apache-2.0

// A user's own unpublished changes: how they are listed, which of them to publish or discard, and
// the clashes with others' changes that publishing asks about.

import { z } from "zod";
import { changedFieldSchema } from "./changes.ts";
import {
  draftActionSchema,
  draftKinds,
  draftsAtOnce,
  type DraftsAsked,
  draftsAskedOf,
  draftsRequestSchema,
} from "./drafts.ts";

// The user's own unpublished changes, one for each record they change, named as the Drafts page
// names drafts, such as "the list Sites" or "the new order for Sites", newest first.
export const unpublishedSchema = z.object({
  changes: z.array(
    z.object({
      subject: z.string(),
      // What the change does to the record, absent for a new order.
      action: draftActionSchema.optional(),
      // True when the change takes back the record's published draft, which publishing removes.
      discarded: z.boolean().optional(),
      // True when it does so only by setting the draft's values back to the live ones.
      setBack: z.boolean().optional(),
      // True when the change came back from a draft an approver rejected, until it is submitted again,
      // and why, where the user may see it.
      rejected: z.boolean().optional(),
      reason: z.string().optional(),
      // Whose waiting draft holds a value this change changes, so it can't be submitted until that
      // draft is approved, rejected or its discard is submitted, with when it was submitted; no
      // names where the user isn't told who made it.
      heldBy: z
        .object({ names: z.array(z.string()), submittedAt: z.string() })
        .optional(),
      // The change's draft, by its key, and the user's other changes it goes together with: those it
      // uses, and those saved with it or in the same fill, which the page ticks with it.
      key: z.string(),
      linked: z.array(z.string()),
    }),
  ),
});

export type Unpublished = z.infer<typeof unpublishedSchema>;

// What submitting someone's unpublished changes asks for when the rejected changes given back to
// them are to stay with them: every change when none is rejected.
export function submittingAllButRejected(changes: Unpublished["changes"]): {
  drafts?: DraftsAsked;
} {
  const chosen = changes
    .filter(({ rejected }) => rejected !== true)
    .map(({ key }) => key);
  return chosen.length === changes.length
    ? {}
    : { drafts: draftsAskedOf(chosen) };
}

// A field the user changed privately that someone else changed since, or with no field a record one
// of them removed, which the role in use no longer sees, so publishing gives it up, keeping the
// other side, rather than ask about what the user can't see.
export const blindFieldSchema = z.object({
  recordType: z.enum(draftKinds),
  recordId: z.string(),
  subject: z.string(),
  field: z.string().optional(),
  // Given up since its column was removed, whatever the role sees.
  columnRemoved: z.literal(true).optional(),
});

export type BlindField = z.infer<typeof blindFieldSchema>;

// How many records' changes publishing or discarding them took.
export const unpublishedDoneSchema = z.object({ total: z.number().int() });

// Publishing also says how many changes it left, since the acting role may not make them, for a role
// that may.
export const unpublishedPublishedSchema = unpublishedDoneSchema.extend({
  left: z.number().int(),
  // How many changes it left private, since another account's waiting draft holds them.
  waiting: z.number().int().optional(),
  // The fields given up, since the role in use no longer sees them or their column was removed, when
  // there are any.
  givenUp: z.array(blindFieldSchema).optional(),
});

export type UnpublishedPublished = z.infer<typeof unpublishedPublishedSchema>;

// The most a clash's token holds.
const tokenLength = 100;

// For a field of a record someone else changed since the user's private change began, which value
// publishing keeps: the user's own, or the one now in the draft or live. With no field, for a whole
// record one of them removed: the user's private change, or the other.
export const resolutionSchema = z.object({
  recordType: z.enum(draftKinds),
  recordId: z.string().min(1),
  field: z.string().min(1).optional(),
  keep: z.enum(["mine", "theirs"]),
  // The token of the clash as the user was shown it, so a side kept no longer holds once the
  // other side has changed again.
  token: z.string().min(1).max(tokenLength),
});

export type Resolution = z.infer<typeof resolutionSchema>;

// The place of a value kept among the others: its record, and its field, if any.
export const resolutionKey = ({
  recordType,
  recordId,
  field,
}: {
  recordType: string;
  recordId: string;
  field?: string | undefined;
}): string => JSON.stringify([recordType, recordId, field ?? null]);

// The user's own changes to publish or discard, by the drafts they make; every change when the
// request has no drafts at all.
export const unpublishedChosenSchema = z.object({
  drafts: draftsRequestSchema.optional(),
});

// Publishing also names which value to keep for each field someone else changed meanwhile.
export const unpublishedPublishSchema = unpublishedChosenSchema.extend({
  resolutions: z.array(resolutionSchema).max(draftsAtOnce).optional(),
});

export type UnpublishedPublish = z.infer<typeof unpublishedPublishSchema>;

// A field the user changed privately that someone else changed since, which publishing asks about.
// Each side is the change from the value both started from, as the change history shows it; both
// are absent for a field the history doesn't show, such as the list a choice is in. With no field,
// the clash is on the whole record: one side removes it, the other changes it.
export const privateConflictSchema = z.object({
  recordType: z.enum(draftKinds),
  recordId: z.string(),
  // The record, as the Drafts page names it.
  subject: z.string(),
  // The field's key, as the draft holds it, for naming the value to keep.
  field: z.string().optional(),
  mine: changedFieldSchema.optional(),
  theirs: changedFieldSchema.optional(),
  // The rest of the choice the field is part of, where either side changed it, such as the day a
  // manager starts. The side kept is kept of it all.
  beside: z
    .array(z.object({ mine: changedFieldSchema, theirs: changedFieldSchema }))
    .optional(),
  // For a clash on the whole record, whose change removes it.
  removedBy: z.enum(["theirs", "mine"]).optional(),
  // Where the other change is: in the published draft, waiting or rejected, or live.
  state: z.enum(["waiting", "rejected", "live"]),
  // Who last changed the field, or the record, in the published draft, of the changes the role
  // sees; null for Fathom itself, a live value, a field whose values aren't shown, or a change made
  // before the user's removal began.
  by: z.string().nullable(),
  // What the user is shown of the other side, which a resolution sends back.
  token: z.string(),
});

export type PrivateConflict = z.infer<typeof privateConflictSchema>;

// Publishing refused for fields someone else changed meanwhile, until a value is kept for each, with
// the keys of the changes it would publish, and the fields it would give up.
export const privateConflictsSchema = z.object({
  error: z.string(),
  conflicts: z.array(privateConflictSchema),
  going: z.array(z.string()),
  givenUp: z.array(blindFieldSchema).optional(),
});

export type PrivateConflicts = z.infer<typeof privateConflictsSchema>;

// Every refusal of a publish: one asking which values to keep, or any other, with the field it is
// about where it is about one.
export const publishRefusalSchema = z.union([
  privateConflictsSchema,
  z.object({ error: z.string(), field: z.string().optional() }),
]);
