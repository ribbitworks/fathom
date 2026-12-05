-- SPDX-License-Identifier: Apache-2.0

-- Discussions on records: their messages, and when each account last read each discussion.

CREATE TABLE "fathom"."discussion_reads" (
	"user_id" text NOT NULL,
	"subject_kind" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	CONSTRAINT "discussion_reads_user_id_subject_kind_subject_id_pk" PRIMARY KEY("user_id","subject_kind","subject_id"),
	CONSTRAINT "discussion_reads_kind" CHECK ("fathom"."discussion_reads"."subject_kind" IN ('feature', 'activity', 'project', 'proposal', 'customer', 'milestone', 'release', 'schedule', 'person', 'hire'))
);
--> statement-breakpoint
CREATE TABLE "fathom"."messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"subject_kind" text NOT NULL,
	"subject_id" uuid NOT NULL,
	"author_id" text NOT NULL,
	"body" text,
	"posted_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"edited_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "messages_kind" CHECK ("fathom"."messages"."subject_kind" IN ('feature', 'activity', 'project', 'proposal', 'customer', 'milestone', 'release', 'schedule', 'person', 'hire')),
	CONSTRAINT "messages_deleted" CHECK (("fathom"."messages"."body" IS NULL) = ("fathom"."messages"."deleted_at" IS NOT NULL)),
	CONSTRAINT "messages_body" CHECK ("fathom"."messages"."body" <> '')
);
--> statement-breakpoint
ALTER TABLE "fathom"."discussion_reads" ADD CONSTRAINT "discussion_reads_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "fathom"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fathom"."messages" ADD CONSTRAINT "messages_author_id_users_id_fk" FOREIGN KEY ("author_id") REFERENCES "fathom"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "messages_discussion_index" ON "fathom"."messages" USING btree ("subject_kind","subject_id","posted_at","id");