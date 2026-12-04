-- SPDX-License-Identifier: Apache-2.0

-- Gives a feature a colour of its own, null while it shows its feature team's.

ALTER TABLE "fathom"."features" ADD COLUMN "colour" text;