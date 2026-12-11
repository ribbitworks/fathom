-- SPDX-License-Identifier: Apache-2.0

-- The month an activity starts, kept as text such as 2027-04, as Needed by is. An activity follows no
-- cycle, so the month has no default.

ALTER TABLE "fathom"."activities" ADD COLUMN "start_month" text;--> statement-breakpoint
ALTER TABLE "fathom"."activities" ADD CONSTRAINT "activities_start_month" CHECK ("fathom"."activities"."start_month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');