-- SPDX-License-Identifier: Apache-2.0

-- Adds calculated columns, Calculated date and Calculated duration, which hold no values: each
-- keeps how it works them out.

ALTER TABLE "fathom"."fields" DROP CONSTRAINT "fields_type_settings";--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD COLUMN "calculation" jsonb;--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD CONSTRAINT "fields_calculation" CHECK (("fathom"."fields"."calculation" IS NOT NULL) = ("fathom"."fields"."type" IN ('calculated_date', 'calculated_duration')));--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD CONSTRAINT "fields_type_settings" CHECK ((("fathom"."fields"."linked_table" IS NOT NULL) = ("fathom"."fields"."type" = 'record')) AND ("fathom"."fields"."linked_table" IS NULL OR "fathom"."fields"."linked_table" IN ('people', 'features', 'projects', 'proposals', 'customers', 'releases', 'feature_teams', 'activities')) AND (("fathom"."fields"."type" = 'choice' AND "fathom"."fields"."list_id" IS NOT NULL AND "fathom"."fields"."visibility" IS NULL) OR ("fathom"."fields"."type" = 'record' AND "fathom"."fields"."list_id" IS NULL AND "fathom"."fields"."visibility" IS NOT NULL) OR ("fathom"."fields"."type" IN ('link', 'note', 'number', 'flag', 'text', 'date', 'duration', 'calculated_date', 'calculated_duration') AND "fathom"."fields"."list_id" IS NULL AND "fathom"."fields"."visibility" IS NOT NULL AND NOT "fathom"."fields"."multiple")));