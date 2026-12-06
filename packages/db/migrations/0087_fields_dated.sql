-- SPDX-License-Identifier: Apache-2.0

-- Lets a People column change over time, its values kept from a day in dated_values.

ALTER TABLE "fathom"."fields" ADD COLUMN "dated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD CONSTRAINT "fields_dated" CHECK (NOT "fathom"."fields"."dated" OR ("fathom"."fields"."table_name" = 'people' AND "fathom"."fields"."type" NOT IN ('note', 'files', 'calculated_date', 'calculated_duration')));