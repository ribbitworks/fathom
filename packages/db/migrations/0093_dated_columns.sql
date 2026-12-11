-- SPDX-License-Identifier: Apache-2.0

-- Columns that change over time: a People column may keep its values from the day each takes effect,
-- in dated_values, as Position does. Set when the column is added; every existing column stays
-- undated.

ALTER TABLE "fathom"."fields" ADD COLUMN "dated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "fathom"."fields" ADD CONSTRAINT "fields_dated" CHECK (NOT "fathom"."fields"."dated" OR ("fathom"."fields"."table_name" = 'people' AND "fathom"."fields"."type" IN ('choice', 'link', 'number', 'flag', 'text', 'date', 'duration', 'effort', 'record')));
