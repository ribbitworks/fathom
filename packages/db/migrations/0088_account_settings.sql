-- SPDX-License-Identifier: Apache-2.0

-- The settings each account keeps for itself, starting with the sidebar's folded sections and the
-- last page opened in each.

CREATE TABLE "fathom"."account_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"folded_sections" text[] DEFAULT '{}'::text[] NOT NULL,
	"last_pages" jsonb DEFAULT '{}'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "fathom"."account_settings" ADD CONSTRAINT "account_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "fathom"."users"("id") ON DELETE cascade ON UPDATE no action;