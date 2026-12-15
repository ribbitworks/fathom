// SPDX-License-Identifier: Apache-2.0

// The refusals of discarding or rejecting what other drafts use, kept apart from the rules that give
// them so every kind's rules may share them.

export const usedTogether =
  "Other drafts use these, so all of them must be rejected together.";

// Discarding something other drafts use, named as the refusal names it.
export const usedByDrafts = (what: string) =>
  `Other drafts use ${what}, so ${what} can't be discarded until they no longer do.`;
