-- SPDX-License-Identifier: Apache-2.0

-- Why an approver rejected the draft a private change came back from, which its maker alone sees
-- until they submit or discard it.

ALTER TABLE "fathom"."private_changes" ADD COLUMN "reason" text;