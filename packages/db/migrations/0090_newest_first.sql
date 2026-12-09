-- SPDX-License-Identifier: Apache-2.0

-- Whether an account's discussions list their newest message first.

ALTER TABLE "fathom"."account_settings" ADD COLUMN "newest_first" boolean DEFAULT false NOT NULL;
