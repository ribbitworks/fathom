-- SPDX-License-Identifier: Apache-2.0

-- Marks the changes in a discard that took back their maker's own private change, so undoing the
-- discard puts them back as private.

ALTER TABLE "fathom"."changes" ADD COLUMN "takes_back_own" boolean DEFAULT false NOT NULL;
