-- SPDX-License-Identifier: Apache-2.0

-- Records when each draft and private change was last written, so a feature team's follows whoever
-- joins or leaves the team on a day that comes while it waits. Those already there count from now.

ALTER TABLE "fathom"."drafts" ADD COLUMN "written_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "fathom"."private_changes" ADD COLUMN "written_at" timestamp with time zone DEFAULT now() NOT NULL;