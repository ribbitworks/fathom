-- SPDX-License-Identifier: Apache-2.0

-- Lookup columns: a column showing one column of the records a Record column on the same table links
-- to, named by the Record column it follows and the column it shows. A lookup keeps its Record
-- column's linked table, and the Record column can't be removed while a lookup follows it.

ALTER TABLE "fathom"."fields" DROP CONSTRAINT "fields_type_settings";--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD COLUMN "lookup_via" uuid;--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD COLUMN "lookup_shows" text;--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD CONSTRAINT "fields_lookup_via_fields_id_fk" FOREIGN KEY ("lookup_via") REFERENCES "fathom"."fields"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "fields_lookup_via_index" ON "fathom"."fields" USING btree ("lookup_via") WHERE "fathom"."fields"."lookup_via" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD CONSTRAINT "fields_lookup" CHECK (("fathom"."fields"."lookup_via" IS NOT NULL) = ("fathom"."fields"."type" = 'lookup') AND ("fathom"."fields"."lookup_shows" IS NOT NULL) = ("fathom"."fields"."type" = 'lookup'));--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD CONSTRAINT "fields_type_settings" CHECK ((("fathom"."fields"."linked_table" IS NOT NULL) = ("fathom"."fields"."type" IN ('record', 'lookup'))) AND ("fathom"."fields"."linked_table" IS NULL OR "fathom"."fields"."linked_table" IN ('people', 'features', 'projects', 'proposals', 'customers', 'milestones', 'releases', 'schedules', 'feature_teams', 'activities', 'planned_hires')) AND (("fathom"."fields"."type" = 'choice' AND "fathom"."fields"."list_id" IS NOT NULL AND "fathom"."fields"."visibility" IS NULL) OR ("fathom"."fields"."type" = 'record' AND "fathom"."fields"."list_id" IS NULL AND "fathom"."fields"."visibility" IS NOT NULL) OR ("fathom"."fields"."type" IN ('link', 'note', 'number', 'flag', 'text', 'date', 'duration', 'effort', 'calculated_date', 'calculated_duration', 'lookup') AND "fathom"."fields"."list_id" IS NULL AND "fathom"."fields"."visibility" IS NOT NULL AND NOT "fathom"."fields"."multiple") OR ("fathom"."fields"."type" = 'files' AND "fathom"."fields"."list_id" IS NULL AND "fathom"."fields"."visibility" IS NOT NULL AND "fathom"."fields"."multiple")));