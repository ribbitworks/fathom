-- SPDX-License-Identifier: Apache-2.0

-- The accounts each message mentions, when the post or edit that named them was saved, and when
-- each was seen.

CREATE TABLE "fathom"."mentions" (
	"message_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"mentioned_at" timestamp with time zone DEFAULT clock_timestamp() NOT NULL,
	"seen_at" timestamp with time zone,
	CONSTRAINT "mentions_message_id_user_id_pk" PRIMARY KEY("message_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "fathom"."mentions" ADD CONSTRAINT "mentions_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "fathom"."messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "fathom"."mentions" ADD CONSTRAINT "mentions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "fathom"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mentions_account_index" ON "fathom"."mentions" USING btree ("user_id","mentioned_at","message_id");
