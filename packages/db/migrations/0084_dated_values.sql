-- SPDX-License-Identifier: Apache-2.0

-- Keeps people's position and manager mark from the day each takes effect, moved from people as first
-- values, as ADR 0005 sets out. The link keys are deferred by hand, since drizzle can't say so;
-- packages/db/src/dated-values.test.ts checks they stay so.

CREATE TABLE "fathom"."dated_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"built_in" text,
	"field_id" uuid,
	"from_date" date,
	"choice_id" uuid,
	"link_address" text,
	"link_text" text,
	"number" numeric,
	"flag" boolean,
	"text" text,
	"date" date,
	"duration_amount" integer,
	"duration_unit" text,
	"linked_person_id" uuid,
	"linked_planned_hire_id" uuid,
	"linked_feature_id" uuid,
	"linked_project_id" uuid,
	"linked_proposal_id" uuid,
	"linked_customer_id" uuid,
	"linked_release_id" uuid,
	"linked_feature_team_id" uuid,
	"linked_activity_id" uuid,
	CONSTRAINT "dated_values_one_column" CHECK (num_nonnulls("fathom"."dated_values"."built_in", "fathom"."dated_values"."field_id") = 1),
	CONSTRAINT "dated_values_built_in_value" CHECK ("fathom"."dated_values"."built_in" IS NULL OR ("built_in" = 'positionId' AND "choice_id" IS NOT NULL AND num_nonnulls(choice_id, link_address, number, flag, text, date, duration_amount, linked_person_id, linked_planned_hire_id, linked_feature_id, linked_project_id, linked_proposal_id, linked_customer_id, linked_release_id, linked_feature_team_id, linked_activity_id) = 1) OR ("built_in" = 'isManager' AND "flag" IS NOT NULL AND num_nonnulls(choice_id, link_address, number, flag, text, date, duration_amount, linked_person_id, linked_planned_hire_id, linked_feature_id, linked_project_id, linked_proposal_id, linked_customer_id, linked_release_id, linked_feature_team_id, linked_activity_id) = 1)),
	CONSTRAINT "dated_values_one_kind" CHECK (num_nonnulls("fathom"."dated_values"."choice_id", "fathom"."dated_values"."link_address", "fathom"."dated_values"."number", "fathom"."dated_values"."flag", "fathom"."dated_values"."text", "fathom"."dated_values"."date", "fathom"."dated_values"."duration_amount", "fathom"."dated_values"."linked_person_id", "fathom"."dated_values"."linked_planned_hire_id", "fathom"."dated_values"."linked_feature_id", "fathom"."dated_values"."linked_project_id", "fathom"."dated_values"."linked_proposal_id", "fathom"."dated_values"."linked_customer_id", "fathom"."dated_values"."linked_release_id", "fathom"."dated_values"."linked_feature_team_id", "fathom"."dated_values"."linked_activity_id") <= 1 AND ("fathom"."dated_values"."link_address" IS NULL) = ("fathom"."dated_values"."link_text" IS NULL) AND ("fathom"."dated_values"."duration_amount" IS NULL) = ("fathom"."dated_values"."duration_unit" IS NULL)),
	CONSTRAINT "dated_values_web_address" CHECK ("fathom"."dated_values"."link_address" IS NULL OR "fathom"."dated_values"."link_address" ~ '^https?://'),
	CONSTRAINT "dated_values_text_not_empty" CHECK ("fathom"."dated_values"."text" <> ''),
	CONSTRAINT "dated_values_duration_unit" CHECK ("fathom"."dated_values"."duration_unit" IS NULL OR "fathom"."dated_values"."duration_unit" IN ('d', 'wd', 'wk', 'mo'))
);
--> statement-breakpoint
ALTER TABLE "fathom"."people" DROP CONSTRAINT "people_position_id_list_items_id_fk";
--> statement-breakpoint
DROP INDEX "fathom"."people_position_index";--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_person_id_people_id_fk" FOREIGN KEY ("person_id") REFERENCES "fathom"."people"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_field_id_fields_id_fk" FOREIGN KEY ("field_id") REFERENCES "fathom"."fields"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_choice_id_list_items_id_fk" FOREIGN KEY ("choice_id") REFERENCES "fathom"."list_items"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_person_id_people_id_fk" FOREIGN KEY ("linked_person_id") REFERENCES "fathom"."people"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_planned_hire_id_planned_hires_id_fk" FOREIGN KEY ("linked_planned_hire_id") REFERENCES "fathom"."planned_hires"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_feature_id_features_id_fk" FOREIGN KEY ("linked_feature_id") REFERENCES "fathom"."features"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_project_id_projects_id_fk" FOREIGN KEY ("linked_project_id") REFERENCES "fathom"."projects"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_proposal_id_proposals_id_fk" FOREIGN KEY ("linked_proposal_id") REFERENCES "fathom"."proposals"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_customer_id_customers_id_fk" FOREIGN KEY ("linked_customer_id") REFERENCES "fathom"."customers"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_release_id_releases_id_fk" FOREIGN KEY ("linked_release_id") REFERENCES "fathom"."releases"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_feature_team_id_feature_teams_id_fk" FOREIGN KEY ("linked_feature_team_id") REFERENCES "fathom"."feature_teams"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "fathom"."dated_values" ADD CONSTRAINT "dated_values_linked_activity_id_activities_id_fk" FOREIGN KEY ("linked_activity_id") REFERENCES "fathom"."activities"("id") ON DELETE no action ON UPDATE no action DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
CREATE UNIQUE INDEX "dated_values_built_in_index" ON "fathom"."dated_values" USING btree ("person_id","built_in",coalesce("from_date", '-infinity'::date)) WHERE "fathom"."dated_values"."built_in" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "dated_values_field_index" ON "fathom"."dated_values" USING btree ("person_id","field_id",coalesce("from_date", '-infinity'::date),coalesce("choice_id", "linked_person_id", "linked_planned_hire_id", "linked_feature_id", "linked_project_id", "linked_proposal_id", "linked_customer_id", "linked_release_id", "linked_feature_team_id", "linked_activity_id", '00000000-0000-0000-0000-000000000000'::uuid)) WHERE "fathom"."dated_values"."field_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_column_index" ON "fathom"."dated_values" USING btree ("field_id") WHERE "fathom"."dated_values"."field_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_choice_index" ON "fathom"."dated_values" USING btree ("choice_id") WHERE "fathom"."dated_values"."choice_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_person_id_index" ON "fathom"."dated_values" USING btree ("linked_person_id") WHERE "fathom"."dated_values"."linked_person_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_planned_hire_id_index" ON "fathom"."dated_values" USING btree ("linked_planned_hire_id") WHERE "fathom"."dated_values"."linked_planned_hire_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_feature_id_index" ON "fathom"."dated_values" USING btree ("linked_feature_id") WHERE "fathom"."dated_values"."linked_feature_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_project_id_index" ON "fathom"."dated_values" USING btree ("linked_project_id") WHERE "fathom"."dated_values"."linked_project_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_proposal_id_index" ON "fathom"."dated_values" USING btree ("linked_proposal_id") WHERE "fathom"."dated_values"."linked_proposal_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_customer_id_index" ON "fathom"."dated_values" USING btree ("linked_customer_id") WHERE "fathom"."dated_values"."linked_customer_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_release_id_index" ON "fathom"."dated_values" USING btree ("linked_release_id") WHERE "fathom"."dated_values"."linked_release_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_feature_team_id_index" ON "fathom"."dated_values" USING btree ("linked_feature_team_id") WHERE "fathom"."dated_values"."linked_feature_team_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "dated_values_linked_activity_id_index" ON "fathom"."dated_values" USING btree ("linked_activity_id") WHERE "fathom"."dated_values"."linked_activity_id" IS NOT NULL;--> statement-breakpoint
INSERT INTO "fathom"."dated_values" ("person_id", "built_in", "choice_id")
SELECT "id", 'positionId', "position_id" FROM "fathom"."people";--> statement-breakpoint
INSERT INTO "fathom"."dated_values" ("person_id", "built_in", "flag")
SELECT "id", 'isManager', "is_manager" FROM "fathom"."people";--> statement-breakpoint
ALTER TABLE "fathom"."people" DROP COLUMN "position_id";--> statement-breakpoint
ALTER TABLE "fathom"."people" DROP COLUMN "is_manager";