-- SPDX-License-Identifier: Apache-2.0

-- The effort typed for a proposal, in hours as a feature's is; null while its features' total stands
-- in for it.

ALTER TABLE "fathom"."proposals" ADD COLUMN "estimate_hours" numeric(12, 2);--> statement-breakpoint
ALTER TABLE "fathom"."proposals" ADD CONSTRAINT "proposals_estimate_not_negative" CHECK ("fathom"."proposals"."estimate_hours" >= 0 AND "fathom"."proposals"."estimate_hours" <> 'NaN');