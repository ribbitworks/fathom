-- SPDX-License-Identifier: Apache-2.0

-- Files a Files column holds: their details, their bytes in pieces, and the value that names each.
-- The pieces are kept uncompressed by hand, since drizzle can't say so; schema-files.test.ts checks
-- they stay so.

CREATE TABLE "fathom"."file_parts" (
	"file_id" uuid NOT NULL,
	"part" integer NOT NULL,
	"bytes" "bytea" NOT NULL,
	CONSTRAINT "file_parts_file_id_part_pk" PRIMARY KEY("file_id","part"),
	CONSTRAINT "file_parts_part" CHECK ("fathom"."file_parts"."part" >= 0),
	CONSTRAINT "file_parts_size" CHECK (octet_length("fathom"."file_parts"."bytes") BETWEEN 1 AND 262144)
);
--> statement-breakpoint
CREATE TABLE "fathom"."files" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"field_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"size" integer NOT NULL,
	"uploaded_by" text NOT NULL,
	"uploaded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"complete" boolean DEFAULT false NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "files_name" CHECK (char_length("fathom"."files"."name") BETWEEN 1 AND 200),
	CONSTRAINT "files_type" CHECK ("fathom"."files"."type" IN ('png', 'jpeg', 'gif', 'webp', 'pdf', 'txt', 'md', 'csv', 'docx', 'xlsx', 'pptx')),
	CONSTRAINT "files_size" CHECK ("fathom"."files"."size" BETWEEN 1 AND 10485760)
);
--> statement-breakpoint
ALTER TABLE "fathom"."field_values" DROP CONSTRAINT "field_values_one_kind";--> statement-breakpoint
ALTER TABLE "fathom"."fields" DROP CONSTRAINT "fields_type_settings";--> statement-breakpoint
ALTER TABLE "fathom"."field_values" ADD COLUMN "file_id" uuid;--> statement-breakpoint
ALTER TABLE "fathom"."file_parts" ADD CONSTRAINT "file_parts_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "fathom"."files"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fathom"."files" ADD CONSTRAINT "files_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "fathom"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "files_uploaded_by_index" ON "fathom"."files" USING btree ("uploaded_by","uploaded_at");--> statement-breakpoint
ALTER TABLE "fathom"."field_values" ADD CONSTRAINT "field_values_file_id_files_id_fk" FOREIGN KEY ("file_id") REFERENCES "fathom"."files"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_person_file_index" ON "fathom"."field_values" USING btree ("field_id","person_id","file_id") WHERE "fathom"."field_values"."person_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_planned_hire_file_index" ON "fathom"."field_values" USING btree ("field_id","planned_hire_id","file_id") WHERE "fathom"."field_values"."planned_hire_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_feature_file_index" ON "fathom"."field_values" USING btree ("field_id","feature_id","file_id") WHERE "fathom"."field_values"."feature_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_activity_file_index" ON "fathom"."field_values" USING btree ("field_id","activity_id","file_id") WHERE "fathom"."field_values"."activity_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_proposal_file_index" ON "fathom"."field_values" USING btree ("field_id","proposal_id","file_id") WHERE "fathom"."field_values"."proposal_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_project_file_index" ON "fathom"."field_values" USING btree ("field_id","project_id","file_id") WHERE "fathom"."field_values"."project_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_customer_file_index" ON "fathom"."field_values" USING btree ("field_id","customer_id","file_id") WHERE "fathom"."field_values"."customer_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_milestone_file_index" ON "fathom"."field_values" USING btree ("field_id","milestone_id","file_id") WHERE "fathom"."field_values"."milestone_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_release_file_index" ON "fathom"."field_values" USING btree ("field_id","release_id","file_id") WHERE "fathom"."field_values"."release_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_release_stream_file_index" ON "fathom"."field_values" USING btree ("field_id","release_stream_id","file_id") WHERE "fathom"."field_values"."release_stream_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "field_values_private_row_file_index" ON "fathom"."field_values" USING btree ("field_id","private_row_id","file_id") WHERE "fathom"."field_values"."private_row_id" IS NOT NULL AND "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "field_values_file_index" ON "fathom"."field_values" USING btree ("file_id") WHERE "fathom"."field_values"."file_id" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "fathom"."field_values" ADD CONSTRAINT "field_values_one_kind" CHECK (num_nonnulls("fathom"."field_values"."choice_id", "fathom"."field_values"."link_address", "fathom"."field_values"."note", "fathom"."field_values"."number", "fathom"."field_values"."flag", "fathom"."field_values"."text", "fathom"."field_values"."date", "fathom"."field_values"."duration_amount", "fathom"."field_values"."linked_person_id", "fathom"."field_values"."linked_planned_hire_id", "fathom"."field_values"."linked_feature_id", "fathom"."field_values"."linked_project_id", "fathom"."field_values"."linked_proposal_id", "fathom"."field_values"."linked_customer_id", "fathom"."field_values"."linked_release_id", "fathom"."field_values"."linked_feature_team_id", "fathom"."field_values"."linked_activity_id", "fathom"."field_values"."file_id") = 1 AND ("fathom"."field_values"."link_address" IS NULL) = ("fathom"."field_values"."link_text" IS NULL) AND ("fathom"."field_values"."duration_amount" IS NULL) = ("fathom"."field_values"."duration_unit" IS NULL));--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD CONSTRAINT "fields_type_settings" CHECK ((("fathom"."fields"."linked_table" IS NOT NULL) = ("fathom"."fields"."type" = 'record')) AND ("fathom"."fields"."linked_table" IS NULL OR "fathom"."fields"."linked_table" IN ('people', 'features', 'projects', 'proposals', 'customers', 'releases', 'feature_teams', 'activities')) AND (("fathom"."fields"."type" = 'choice' AND "fathom"."fields"."list_id" IS NOT NULL AND "fathom"."fields"."visibility" IS NULL) OR ("fathom"."fields"."type" = 'record' AND "fathom"."fields"."list_id" IS NULL AND "fathom"."fields"."visibility" IS NOT NULL) OR ("fathom"."fields"."type" IN ('link', 'note', 'number', 'flag', 'text', 'date', 'duration', 'effort', 'calculated_date', 'calculated_duration') AND "fathom"."fields"."list_id" IS NULL AND "fathom"."fields"."visibility" IS NOT NULL AND NOT "fathom"."fields"."multiple") OR ("fathom"."fields"."type" = 'files' AND "fathom"."fields"."list_id" IS NULL AND "fathom"."fields"."visibility" IS NOT NULL AND "fathom"."fields"."multiple")));--> statement-breakpoint
ALTER TABLE "fathom"."file_parts" ALTER COLUMN "bytes" SET STORAGE EXTERNAL;
