-- SPDX-License-Identifier: Apache-2.0

-- Records the days a change to who is on a feature team, or leads it, gives people, so readers who
-- don't see the days are told of each person only once theirs comes.

ALTER TABLE "fathom"."changes" ADD COLUMN "people_days" jsonb;
