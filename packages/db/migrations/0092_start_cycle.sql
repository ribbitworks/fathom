-- SPDX-License-Identifier: Apache-2.0

-- A feature's start cycle: known by its schedule and the day it starts, as its target cycle is, and
-- whole or empty. Left empty, the feature starts in its target cycle.

ALTER TABLE "fathom"."features" ADD COLUMN "start_stream_id" uuid;--> statement-breakpoint
ALTER TABLE "fathom"."features" ADD COLUMN "start_cycle" date;--> statement-breakpoint
ALTER TABLE "fathom"."features" ADD CONSTRAINT "features_start_stream_id_release_streams_id_fk" FOREIGN KEY ("start_stream_id") REFERENCES "fathom"."release_streams"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "features_start_index" ON "fathom"."features" USING btree ("start_stream_id","start_cycle");--> statement-breakpoint
ALTER TABLE "fathom"."features" ADD CONSTRAINT "features_start_whole" CHECK (("fathom"."features"."start_stream_id" IS NULL) = ("fathom"."features"."start_cycle" IS NULL));