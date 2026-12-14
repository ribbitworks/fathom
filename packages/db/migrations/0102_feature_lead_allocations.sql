-- SPDX-License-Identifier: Apache-2.0

-- Gives the Feature Lead starting role View Allocations, so it opens Capacity to see who is on its
-- team, and words its description to say so, only where the role still has the description Fathom
-- gave it.

INSERT INTO "fathom"."role_permissions" ("role_id", "permission")
SELECT "id", 'allocations:view' FROM "fathom"."roles"
WHERE "key" = 'feature-lead'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "fathom"."roles"
SET "description" = 'Sees the plan, people''s General details, allocations and the planning settings, edits features and estimates, and edits feature teams and which team each feature has.'
WHERE "key" = 'feature-lead'
  AND "description" = 'Sees the plan, people''s General details and the planning settings, edits features and estimates, and edits feature teams and which team each feature has.';
