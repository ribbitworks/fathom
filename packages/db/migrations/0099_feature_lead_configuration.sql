-- SPDX-License-Identifier: Apache-2.0

-- Gives the Feature Lead starting role View Configuration, since a feature's team size, and so
-- whether it is short or over, needs the planning settings, and words its description to say so,
-- only where the role still has the description Fathom gave it. Then fits the views of Capacity's
-- old Feature teams tab to Features, which took its table.

INSERT INTO "fathom"."role_permissions" ("role_id", "permission")
SELECT "id", 'configuration:view' FROM "fathom"."roles"
WHERE "key" = 'feature-lead'
ON CONFLICT DO NOTHING;
--> statement-breakpoint
UPDATE "fathom"."roles"
SET "description" = 'Sees the plan, people''s General details and the planning settings, edits features and estimates, and edits feature teams and which team each feature has.'
WHERE "key" = 'feature-lead'
  AND "description" = 'Sees the plan and people''s General details, edits features and estimates, and edits feature teams and which team each feature has.';
--> statement-breakpoint
-- Views of the Feature teams tab, whose rows were people, open on Features, whose rows are work:
-- each drops its filter by feature team, which would match no work, and its grouping by manager,
-- which work doesn't have, keeping its name, search and the rest.
UPDATE "fathom"."saved_views"
SET "definition" = "definition" #- '{filters,any-month}'
WHERE "table_name" = 'feature-assignments';
--> statement-breakpoint
UPDATE "fathom"."saved_views"
SET "definition" = "definition" - 'grouping' - 'thenBy'
WHERE "table_name" = 'feature-assignments' AND "definition" ->> 'grouping' = 'manager';
--> statement-breakpoint
UPDATE "fathom"."saved_views"
SET "definition" = "definition" - 'thenBy'
WHERE "table_name" = 'feature-assignments' AND "definition" ->> 'thenBy' = 'manager';
--> statement-breakpoint
UPDATE "fathom"."last_views"
SET "definition" = "definition" #- '{filters,any-month}'
WHERE "table_name" = 'feature-assignments';
--> statement-breakpoint
UPDATE "fathom"."last_views"
SET "definition" = "definition" - 'grouping' - 'thenBy'
WHERE "table_name" = 'feature-assignments' AND "definition" ->> 'grouping' = 'manager';
--> statement-breakpoint
UPDATE "fathom"."last_views"
SET "definition" = "definition" - 'thenBy'
WHERE "table_name" = 'feature-assignments' AND "definition" ->> 'thenBy' = 'manager';
